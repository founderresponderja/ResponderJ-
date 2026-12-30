
import { BillingService } from "../services/billing-service.js";
import { requireAuth } from "../auth.js";
import { refuseMember } from "../middleware/member-rules.js";
import { storage } from "../storage.js";
import {
  decideWebhookReplay,
  normalizeInterval,
  lookupKeyFor,
  isPaidPlan,
  checkoutTaxParams,
  envFlag,
  isOtherApp,
  isLiveSubscription,
  stripeLocale,
  STRIPE_APP,
} from "../services/billing-logic.js";
import { requestLang } from "../i18n/messages.js";
import Stripe from "stripe";

const STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || "";
if (!STRIPE_SECRET_KEY) {
  console.warn("[stripe] STRIPE_SECRET_KEY is not configured. Checkout will fail.");
}
const stripe = new Stripe(STRIPE_SECRET_KEY || "sk_test_mock", {
  apiVersion: "2025-07-30.basil" as any,
});

const getEnv = (...keys: string[]) => {
  for (const key of keys) {
    const value = process.env[key];
    if (value) return value;
  }
  return undefined;
};

export function registerBillingRoutes(app: any) {
  const CHECKOUT_PLANS: Record<string, { label: string; amount: number; description: string; envPriceKeys: string[] }> = {
    starter: {
      label: "Essencial",
      amount: 1999,
      description: "50 respostas IA, 1 utilizador",
      envPriceKeys: ["STRIPE_PRICE_ID_STARTER", "STRIPE_STARTER_PRICE_ID"],
    },
    pro: {
      label: "Profissional",
      amount: 4999,
      description: "150 respostas IA, 1 utilizador, suporte prioritario",
      envPriceKeys: ["STRIPE_PRICE_ID_PRO", "STRIPE_PRO_PRICE_ID"],
    },
    agency: {
      label: "Agencia/Enterprise",
      amount: 14999,
      description: "500 respostas IA, 5 utilizadores, suporte prioritario",
      envPriceKeys: ["STRIPE_PRICE_ID_AGENCY", "STRIPE_AGENCY_PRICE_ID"],
    },
  };

  // GET /api/billing/me
  // Single source of truth for the frontend's subscription state.
  // Reads exclusively from the DB; Stripe is updated only via webhooks.
  app.get("/api/billing/me", requireAuth, async (req: any, res: any) => {
    try {
      let user = req.user;
      if (!user) {
        return res.status(401).json({ message: "Inicie sessão para continuar." });
      }
      // RJ-13.7: mês do Gratuito acabado, ou plano dado à mão sem Stripe e acabado → renova já,
      // em vez de deixar a conta sem plano até ao agendamento diário.
      const { freePlanRenewal } = await import("../../shared/plans.js");
      if (freePlanRenewal(user)) {
        const { renewFreePlanFor } = await import("../services/free-plan-renewal.js");
        if (await renewFreePlanFor(Number(user.id))) user = (await storage.getUser(user.id)) ?? user;
      }

      // Plan capabilities (imported lazily to avoid circular deps at module load)
      const { PLAN_CAPABILITIES, normalizePlan } = await import("../../shared/planCapabilities.js");
      const planId = normalizePlan(user.subscriptionPlan || user.selectedPlan || "trial");
      const caps = PLAN_CAPABILITIES[planId];

      const creditsTotal = caps.maxResponses === -1 ? -1 : caps.maxResponses;
      const creditsRemaining = Number(user.credits ?? 0);
      // Conta recriada a meio do mês: já nasce com respostas gastas (deleted-accounts.ts), e o menu não pode dizer «0 de 15».
      const used = Number(user.creditsUsedThisPeriod ?? 0);
      const creditsUsedThisPeriod = planId === "trial" ? Math.max(used, creditsTotal - creditsRemaining) : used;

      const trialEndsAt = user.currentPeriodEnd || null;
      const now = new Date();

      // Status: derive from the plan and Stripe subscription presence
      let status: "active" | "trial" | "expired" | "canceled" = "trial";
      if (user.isAdmin || user.isSuperAdmin) {
        // Administradores têm sempre acesso, sem subscrição Stripe.
        status = "active";
      } else if (planId === "trial") {
        // RJ-13.7: o plano Gratuito não acaba (as respostas renovam todos os meses).
        status = "active";
      } else {
        // Ativo com subscrição Stripe, ou até ao fim do período pago/atribuído
        // (plano dado pelo backoffice, ou subscrição cancelada que ainda não chegou ao fim).
        // Depois disso o agendamento diário passa a conta ao Gratuito (free-plan-renewal.ts).
        const periodEnd = user.currentPeriodEnd ? new Date(user.currentPeriodEnd).getTime() : 0;
        status = user.stripeSubscriptionId || periodEnd > now.getTime() ? "active" : "expired";
      }

      // Count connected social platforms for the current user (direct DB query)
      let platformsConnected = 0;
      try {
        const { db } = await import("../db.js");
        const { socialPlatformConnections } = await import("../../shared/schema.js");
        const { and, eq, sql } = await import("drizzle-orm");
        const result = await db
          .select({ count: sql<number>`count(*)::int` })
          .from(socialPlatformConnections)
          .where(
            and(
              eq(socialPlatformConnections.userId, user.id),
              eq(socialPlatformConnections.status, "connected")
            )
          );
        platformsConnected = result[0]?.count ?? 0;
      } catch (e: any) {
        console.warn("[billing/me] could not count platforms:", e?.message);
      }

      const platformsLimit = caps.maxPlatforms === -1 ? -1 : caps.maxPlatforms;

      const { platformRole } = await import("../middleware/roles.js");
      return res.json({
        role: platformRole(user),
        // RJ-5.5: membro da equipa a trabalhar na conta da agência.
        teamMember: req.member
          ? { email: req.member.email, role: req.memberRole || "member", agencyName: req.agency?.name || null }
          : null,
        planId,
        status,
        // RJ-13.7: já não há período de teste; currentPeriodEnd do Gratuito é a data em que as respostas renovam.
        isTrialing: false,
        trialEndsAt: null,
        renewsAt: planId === "trial" && trialEndsAt ? new Date(trialEndsAt).toISOString() : null,
        creditsRemaining,
        creditsTotal,
        creditsUsedThisPeriod,
        currentPeriodStart: user.currentPeriodStart ? new Date(user.currentPeriodStart).toISOString() : null,
        currentPeriodEnd: user.currentPeriodEnd ? new Date(user.currentPeriodEnd).toISOString() : null,
        platformsConnected,
        platformsLimit,
        stripeCustomerId: user.stripeCustomerId || null,
        // RJ-3.2: estado no Stripe e cancelamento agendado.
        subscriptionStatus: user.subscriptionStatus || null,
        cancelAtPeriodEnd: Boolean(user.cancelAtPeriodEnd),
        stripeSubscriptionId: user.stripeSubscriptionId || null,
        capabilities: {
          hasAnalytics: caps.hasAnalytics,
          hasAdvancedAnalytics: caps.hasAdvancedAnalytics,
          hasAgentTraining: caps.hasAgentTraining,
          hasAutoResponse: caps.hasAutoResponse,
          hasClientManagement: caps.hasClientManagement,
          hasWhiteLabel: caps.hasWhiteLabel,
        },
      });
    } catch (error: any) {
      console.error("[billing/me] error:", error?.message || error);
      return res.status(500).json({ message: "Não foi possível carregar a subscrição." });
    }
  });

  // Obter informações de billing
  app.get("/api/billing/info", requireAuth, async (req: any, res: any) => {
    try {
      const userId = req.user?.id || req.user?.claims?.sub;

      if (!userId) {
        return res.status(401).json({ error: "Inicie sessão para continuar." });
      }

      const billingInfo = await BillingService.getUserBillingInfo(userId);
      // As faturas (com a morada e o NIF) são só do dono da conta.
      res.json(req.member ? { ...billingInfo, invoices: [] } : billingInfo);
    } catch (error: any) {
      console.error("Erro ao obter informações de billing:", error);
      res.status(500).json({ error: "Não foi possível carregar a subscrição." });
    }
  });

  // Webhook do Stripe para eventos de pagamento
  app.post("/api/billing/webhook", async (req: any, res: any) => {
    try {
      const signature = req.headers["stripe-signature"] as string | undefined;
      const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
      if (!signature || !webhookSecret) {
        return res.status(400).json({ error: "Webhook signature/secret em falta." });
      }

      const payload = req.body;
      let event: Stripe.Event;
      try {
        event = stripe.webhooks.constructEvent(payload, signature, webhookSecret);
      } catch (error: any) {
        console.error("[webhook] invalid signature:", error?.message);
        return res.status(400).json({ error: "Invalid webhook signature" });
      }

      // RJ-3.1: idempotência. Regista o evento; se já foi processado, não volta a processar.
      const { db } = await import("../db.js");
      const { stripeEvents } = await import("../../shared/schema.js");
      const { eq, sql } = await import("drizzle-orm");
      const [claimed] = await db.insert(stripeEvents)
        .values({ id: event.id, type: event.type })
        .onConflictDoNothing()
        .returning({ id: stripeEvents.id });
      if (!claimed) {
        const [prev] = await db.select().from(stripeEvents).where(eq(stripeEvents.id, event.id));
        if (decideWebhookReplay(prev) === "skip") {
          console.log(`[webhook] duplicate ${event.type} ${event.id} (${prev?.status}); skipped`);
          return res.json({ received: true, duplicate: true });
        }
        // Falhou antes (ou ficou preso): o Stripe está a repetir, por isso tenta-se outra vez.
        await db.update(stripeEvents)
          .set({ status: "processing", attempts: sql`${stripeEvents.attempts} + 1`, error: null })
          .where(eq(stripeEvents.id, event.id));
      }

      // Objeto (não "let") para o TypeScript não estreitar o valor a null depois do switch.
      const outcome: { error: string | null; ignored: boolean } = { error: null, ignored: false };
      /** De outro produto da mesma conta Stripe: fica registado como ignorado, para se perceber porque não fez nada. */
      const note = (result: { reason?: string }) => { outcome.ignored = result.reason === "other_product"; };
      const fail = (where: string, error: any) => {
        outcome.error = `${where}: ${error?.message || error}`;
        console.error(`[webhook] ${where} failed:`, error);
      };

      switch (event.type) {
        // Débito direto SEPA e outros métodos com confirmação mais tarde: o pagamento só fica
        // confirmado neste segundo aviso. Tratado como o checkout concluído (idempotente).
        case 'checkout.session.async_payment_succeeded':
        case 'checkout.session.completed': {
          const session = event.data.object as Stripe.Checkout.Session;
          try {
            // RJ-6.3: liga o cliente Stripe ao utilizador que fez o checkout (client_reference_id).
            // Sem isto o primeiro pagamento não encontrava o utilizador e o plano não era aplicado.
            const refUserId = Number(session.client_reference_id);
            const sessionCustomer = typeof session.customer === "string" ? session.customer : (session.customer as any)?.id;
            // Só nas nossas compras: outro produto da mesma conta Stripe pode ter um utilizador com o mesmo número.
            if (session.metadata?.app === STRIPE_APP && sessionCustomer && Number.isInteger(refUserId) && refUserId > 0) {
              const refUser = await storage.getUser(refUserId);
              if (refUser && !refUser.stripeCustomerId) {
                await storage.updateUserStripeCustomerId(refUserId, sessionCustomer);
              }
            }
            if (session.subscription) {
              const subscription = await stripe.subscriptions.retrieve(session.subscription as string);
              note(await BillingService.syncSubscriptionToDatabase(subscription, { resetCreditsOnPlanChange: true }));
            }
            console.log(`[webhook] checkout completed for customer ${session.customer}`);
          } catch (error: any) {
            fail("checkout.session.completed", error);
          }
          break;
        }

        case 'customer.subscription.created': {
          const subscription = event.data.object as Stripe.Subscription;
          try {
            note(await BillingService.syncSubscriptionToDatabase(subscription, { resetCreditsOnPlanChange: true }));
          } catch (error: any) {
            fail("customer.subscription.created", error);
          }
          break;
        }

        case 'customer.subscription.updated': {
          const subscription = event.data.object as Stripe.Subscription;
          try {
            note(await BillingService.syncSubscriptionToDatabase(subscription));
          } catch (error: any) {
            fail("customer.subscription.updated", error);
          }
          break;
        }

        case 'customer.subscription.deleted': {
          const subscription = event.data.object as Stripe.Subscription;
          try {
            note(await BillingService.handleSubscriptionDeleted(subscription));
          } catch (error: any) {
            fail("customer.subscription.deleted", error);
          }
          break;
        }

        case 'invoice.payment_failed': {
          try {
            note(await BillingService.handlePaymentFailure(event.data.object as Stripe.Invoice));
          } catch (error: any) {
            fail("invoice.payment_failed", error);
          }
          break;
        }

        case 'checkout.session.async_payment_failed': {
          // O débito SEPA (ou outro pagamento confirmado mais tarde) falhou. A subscrição fica
          // incompleta e não dá o plano (subscriptionAccess "pending"); o Stripe avisa o cliente.
          const session = event.data.object as Stripe.Checkout.Session;
          console.warn(`[webhook] async payment failed for checkout ${session.id} (customer ${session.customer})`);
          break;
        }

        case 'charge.refunded': {
          // Reembolso: o dinheiro volta ao cliente. O plano não muda sozinho (cancelar é outro passo,
          // feito no portal ou no painel). A nota de crédito é emitida pela aplicação de faturação
          // ligada ao Stripe (InvoiceXpress). Aqui fica só o registo, ligado ao utilizador.
          const charge = event.data.object as Stripe.Charge;
          try {
            const customerId = typeof charge.customer === "string" ? charge.customer : (charge.customer as any)?.id;
            const user = customerId ? await storage.getUserByStripeCustomerId(customerId) : undefined;
            console.log(
              `[webhook] refund ${charge.id}: ${charge.amount_refunded / 100} ${charge.currency} ` +
              `of ${charge.amount / 100} (customer ${customerId || "?"}, user ${user?.id ?? "?"})`,
            );
          } catch (error: any) {
            fail("charge.refunded", error);
          }
          break;
        }

        default:
          console.log("[webhook] unhandled event:", event.type);
      }

      // RJ-3.2: se o processamento falhou, devolve 500 para o Stripe voltar a tentar
      // (antes devolvia sempre 200 e o evento perdia-se).
      await db.update(stripeEvents)
        .set(outcome.error
          ? { status: "failed", error: outcome.error.slice(0, 1000) }
          : outcome.ignored
            ? { status: "ignored", error: "other_product", processedAt: new Date() }
            : { status: "processed", processedAt: new Date() })
        .where(eq(stripeEvents.id, event.id));
      if (outcome.error) return res.status(500).json({ received: true, processed: false });
      res.json({ received: true, verified: true });
    } catch (error: any) {
      console.error("[webhook] unexpected error:", error);
      res.status(500).json({ error: "Webhook processing error" });
    }
  });

  // RJ-3.2: portal do cliente do Stripe (cancelar, mudar de plano, atualizar o cartão, ver faturas).
  // Bloqueado para sandboxes e para membros de equipa (só o dono paga), ver server/auth.ts.
  app.post("/api/billing/portal", requireAuth, refuseMember, async (req: any, res: any) => {
    try {
      if (!STRIPE_SECRET_KEY) return res.status(500).json({ error: "Os pagamentos não estão disponíveis neste momento. Contacte o suporte." });
      const user = await storage.getUser(req.user?.id);
      if (!user?.stripeCustomerId) {
        return res.status(400).json({ error: "Ainda não tem subscrição. Escolha um plano primeiro." });
      }
      const session = await openPortal(req, user.stripeCustomerId);
      res.json({ url: session.url });
    } catch (error: any) {
      console.error("[stripe] portal error:", error?.message);
      // A mensagem do Stripe fica só no registo do servidor: pode trazer IDs internos.
      res.status(500).json({ error: "Não foi possível abrir a gestão da subscrição." });
    }
  });
  const openPortal = (req: any, customer: string) => {
    const baseUrl = process.env.APP_BASE_URL || `${req.protocol}://${req.get("host")}`;
    return stripe.billingPortal.sessions.create({
      customer,
      return_url: `${baseUrl}/?portal=return`,
      locale: stripeLocale(requestLang(req.headers)),
    });
  };

  // Listar planos disponíveis
  app.get("/api/billing/plans", async (req: any, res: any) => {
    try {
      res.json(BillingService.PAYMENT_PLANS);
    } catch (error: any) {
      console.error("Erro ao listar planos:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/billing/create-checkout-session", requireAuth, refuseMember, async (req: any, res: any) => {
    try {
      if (!STRIPE_SECRET_KEY) {
        console.error("[stripe] checkout error: STRIPE_SECRET_KEY is not configured");
        return res.status(500).json({
          error: "Os pagamentos não estão disponíveis neste momento. Contacte o suporte.",
          code: "stripe_not_configured",
        });
      }

      // Identity comes from the verified session, never from the request body (RJ-1.7).
      const clerkUserId = String(req.clerkUserId || "");
      const email = String(req.user?.email || "");
      const { planId } = req.body || {};
      if (!email) {
        return res.status(400).json({ error: "Falta o email para abrir o pagamento." });
      }
      if (!planId || !CHECKOUT_PLANS[planId]) {
        return res.status(400).json({ error: "Plano inválido para checkout." });
      }

      // Uma conta, uma subscrição. Quem decide é a Stripe e não a nossa base de dados, que pode ter perdido um aviso.
      // Para isso, a conta tem de ter um cliente na Stripe antes de pagar. A chave evita dois clientes para dois cliques.
      const buyer = await storage.getUser(req.user?.id);
      let customer = buyer?.stripeCustomerId || "";
      if (!customer) {
        const created = await stripe.customers.create(
          { email, metadata: { app: STRIPE_APP, userId: String(req.user?.id || "") } },
          { idempotencyKey: `${STRIPE_APP}-cliente-${req.user?.id}` },
        );
        customer = created.id;
        await storage.updateUser(req.user.id, { stripeCustomerId: customer } as any);
      } else {
        const { data } = await stripe.subscriptions.list({ customer, status: "all", limit: 100 });
        if (data.some(isLiveSubscription)) {
          const portal = await openPortal(req, customer);
          return res.json({ url: portal.url });
        }
      }

      const baseUrl = process.env.APP_BASE_URL || `${req.protocol}://${req.get("host")}`;
      const selectedPlan = CHECKOUT_PLANS[planId];
      const interval = normalizeInterval(req.body?.interval);

      // Preços novos: procurados pelo nome interno (rj_<plano>_<mensal|anual>). Se a conta Stripe
      // ainda não os tiver (o live, por agora), usa-se o caminho antigo das variáveis STRIPE_PRICE_ID_*.
      let lookupPriceId: string | undefined;
      if (isPaidPlan(planId)) {
        const lookupKey = lookupKeyFor(planId, interval);
        const found = await stripe.prices.list({ lookup_keys: [lookupKey], active: true, limit: 1 });
        lookupPriceId = found.data[0]?.id;
      }
      if (interval === "year" && !lookupPriceId) {
        return res.status(400).json({ error: "O plano anual ainda não está disponível.", code: "annual_unavailable" });
      }
      const priceId = lookupPriceId || getEnv(...selectedPlan.envPriceKeys);

      console.log("[stripe] creating checkout session", {
        planId,
        interval,
        priceSource: lookupPriceId ? "lookup_key" : priceId ? "env" : "inline",
        priceIdResolved: !!priceId,
        priceIdPreview: priceId ? `${priceId.slice(0, 10)}...` : "inline_price_data_fallback",
        envKeysChecked: selectedPlan.envPriceKeys,
        liveMode: STRIPE_SECRET_KEY.startsWith("sk_live_"),
        testMode: STRIPE_SECRET_KEY.startsWith("sk_test_"),
        baseUrl,
      });

      // IVA automático, morada e NIF / número de IVA europeu: só com STRIPE_TAX_CHECKOUT=true.
      // Códigos promocionais (PILOTO50): também com STRIPE_PROMO_CODES=true. Sem as variáveis, o live fica igual.
      const taxParams = checkoutTaxParams({
        enabled: envFlag(process.env.STRIPE_TAX_CHECKOUT),
        existingCustomer: true,
      });
      const session = await stripe.checkout.sessions.create({
        mode: "subscription",
        locale: stripeLocale(requestLang(req.headers)),
        // RJ-6.3: sempre o mesmo cliente, para o pagamento chegar à conta certa.
        customer,
        ...taxParams,
        ...(envFlag(process.env.STRIPE_PROMO_CODES) ? { allow_promotion_codes: true } : {}),
        // RJ-6.3: identificam o utilizador quando o Stripe avisa do pagamento (webhook).
        client_reference_id: String(req.user?.id || ""),
        metadata: {
          app: STRIPE_APP,
          userId: String(req.user?.id || ""),
          clerkUserId: clerkUserId || "",
          planId: planId || "",
          interval,
        },
        subscription_data: {
          metadata: {
            app: STRIPE_APP,
            userId: String(req.user?.id || ""),
            clerkUserId: clerkUserId || "",
            planId: planId || "",
            interval,
          },
        },
        line_items: priceId
          ? [{ price: priceId, quantity: 1 }]
          : [
              {
                price_data: {
                  currency: "eur",
                  product_data: {
                    name: `Responder Já ${selectedPlan.label}`,
                    description: selectedPlan.description,
                  },
                  recurring: {
                    interval: "month",
                  },
                  unit_amount: selectedPlan.amount,
                },
                quantity: 1,
              },
            ],
        success_url: `${baseUrl}/?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${baseUrl}/?checkout=cancelled`,
      });

      // Um pagamento aberto noutro separador deixa de servir: só o último se pode pagar.
      const open = await stripe.checkout.sessions.list({ customer, status: "open", limit: 100 });
      for (const other of open.data) {
        if (other.id !== session.id && other.created <= session.created && !isOtherApp(other.metadata)) await stripe.checkout.sessions.expire(other.id);
      }

      res.json({ sessionId: session.id, url: session.url });
    } catch (error: any) {
      // Detailed Stripe error logging (type, code, param and request id are the fields
      // Stripe enriches its errors with; they are invaluable when diagnosing 4xx replies).
      console.error("[stripe] checkout error:", error?.message, error?.type, {
        code: error?.code,
        param: error?.param,
        statusCode: error?.statusCode,
        requestId: error?.requestId,
        raw: error?.raw,
      });
      res.status(500).json({
        error: "Não foi possível abrir o pagamento. Tente outra vez.",
        code: error?.code,
        type: error?.type,
      });
    }
  });
}
