// RJ-6.3: regras onde o dinheiro e os créditos se movem, sem acesso à base de dados nem ao
// Stripe, para poderem ser testadas (tests/billing-logic.test.ts). O código que fala com a
// base de dados e com o Stripe (billing-service.ts, routes/billing.ts, routes.ts) usa estas
// funções e só trata de ler e gravar.

import { PLANS, nextMonthlyRenewal } from "../../shared/plans.js";
import { PLATFORM_LABELS } from "../../shared/publish-modes.js";

export type PaidPlan = "starter" | "pro" | "agency";
export const PAID_PLANS: PaidPlan[] = ["starter", "pro", "agency"];

export function isPaidPlan(value: unknown): value is PaidPlan {
  return typeof value === "string" && (PAID_PLANS as string[]).includes(value);
}

// ---------------------------------------------------------------------------------------------
// Preços do Stripe por nome interno (lookup key). Criados na Sandbox a 27/11/2026:
// rj_essencial_mensal, rj_essencial_anual, rj_profissional_mensal, ... O código procura o preço
// pelo nome, por isso não depende dos IDs (que mudam entre a Sandbox e o live).
// ---------------------------------------------------------------------------------------------
export type BillingInterval = "month" | "year";

const LOOKUP_PLAN_NAME: Record<PaidPlan, string> = {
  starter: "essencial",
  pro: "profissional",
  agency: "agencia",
};

/** Mensal por omissão; aceita "year"/"anual"/"yearly" para o anual. */
export function normalizeInterval(value: unknown): BillingInterval {
  const v = String(value || "").toLowerCase();
  return v === "year" || v === "anual" || v === "yearly" || v === "annual" ? "year" : "month";
}

export function lookupKeyFor(planId: PaidPlan, interval: BillingInterval): string {
  return `rj_${LOOKUP_PLAN_NAME[planId]}_${interval === "year" ? "anual" : "mensal"}`;
}

/** Plano a partir do nome interno do preço (rj_profissional_anual -> pro). */
export function planFromLookupKey(lookupKey?: string | null): PaidPlan | null {
  const match = /^rj_([a-z]+)_(mensal|anual)$/.exec(String(lookupKey || ""));
  if (!match) return null;
  const found = PAID_PLANS.find((key) => LOOKUP_PLAN_NAME[key] === match[1]);
  return found || null;
}

/**
 * Que plano corresponde a uma subscrição do Stripe.
 * 1) Pelo price ID configurado nas variáveis STRIPE_PRICE_ID_* (o caminho atual no live).
 * 2) Pelo nome interno do preço (lookup key rj_<plano>_<mensal|anual>), o caminho dos preços novos.
 * 3) Se não houver correspondência, pelo planId que o próprio checkout escreveu nos metadados
 *    da subscrição. Isto cobre o checkout sem price ID configurado (preço inline), que antes
 *    deixava o cliente a pagar sem nunca receber o plano.
 */
export function resolvePaidPlan(input: {
  priceId?: string | null;
  lookupKey?: string | null;
  metadataPlanId?: string | null;
  env: Record<string, string | undefined>;
}): { planId: PaidPlan | null; via: "price" | "lookup_key" | "metadata" | null } {
  const priceId = input.priceId || "";
  if (priceId) {
    for (const key of PAID_PLANS) {
      const ids = (PLANS[key].stripePriceEnv || []).map((name) => input.env[name] || "");
      if (ids.some((id) => id && id === priceId)) return { planId: key, via: "price" };
    }
  }
  const byLookup = planFromLookupKey(input.lookupKey);
  if (byLookup) return { planId: byLookup, via: "lookup_key" };
  if (isPaidPlan(input.metadataPlanId)) return { planId: input.metadataPlanId, via: "metadata" };
  return { planId: null, via: null };
}

/**
 * Marca das compras do Responder Já no Stripe (metadata.app). A conta Stripe é partilhada com outros produtos
 * da Amplia e os avisos deles também chegam aqui, com números de utilizador e nomes de plano que podem ser iguais.
 */
export const STRIPE_APP = "responderja";

/** Com a marca de outro produto: nunca é nosso, mesmo que o cliente do Stripe seja o mesmo. */
export const isOtherApp = (metadata?: Record<string, string> | null) => !!metadata?.app && metadata.app !== STRIPE_APP;

/** Fim do período pago (segundos). Desde a versão 2025-03-31 da API do Stripe está nos items; antes, na subscrição. */
export const subscriptionPeriodEnd = (sub: any): number | null => sub?.current_period_end ?? sub?.items?.data?.[0]?.current_period_end ?? null;

/** Subscrição de uma fatura. Desde a versão 2025-03-31 da API do Stripe está em `parent`; antes, em `subscription`. */
export function invoiceSubscriptionId(invoice: any): string | null {
  const sub = invoice?.parent?.subscription_details?.subscription ?? invoice?.subscription;
  return (typeof sub === "string" ? sub : sub?.id) || null;
}

/** Email de pagamento falhado. O que acontece ao plano depende de o Stripe ainda voltar a tentar. */
export function paymentFailedEmail(invoice: any, firstName: string | null | undefined, baseUrl: string): { subject: string; text: string } {
  const number = invoice?.number || invoice?.id;
  const plans = `${baseUrl} → Planos`;
  const body = invoice?.billing_reason === "subscription_create"
    ? `O primeiro pagamento da sua subscrição do Responder Já não passou (fatura ${number}), por isso o plano ainda não ficou ativo.\n\nPara o ativar, escolha-o outra vez em ${plans} e use outro método de pagamento.`
    : invoice?.next_payment_attempt
      ? `Não conseguimos cobrar a renovação da sua subscrição do Responder Já (fatura ${number}).\n\nO seu plano continua ativo enquanto voltamos a tentar nos próximos dias. Para evitar a interrupção, atualize o cartão em ${plans} → "Gerir subscrição e pagamento".`
      : `Não conseguimos cobrar a renovação da sua subscrição do Responder Já (fatura ${number}) e já não vamos voltar a tentar.\n\nA sua conta passa ao plano Gratuito, com 15 respostas por mês. Os seus negócios, avaliações e respostas continuam guardados. Para voltar ao seu plano, escolha-o em ${plans}.`;
  return { subject: "O pagamento da sua subscrição falhou", text: `Olá${firstName ? ` ${firstName}` : ""},\n\n${body}\n\nEquipa Responder Já` };
}

/**
 * Parâmetros fiscais do checkout (IVA automático, morada e NIF / número de IVA europeu,
 * códigos promocionais). Só ligados com STRIPE_TAX_CHECKOUT=true: no live o Stripe Tax ainda
 * não está configurado e, sem ele, o Stripe recusa o checkout com automatic_tax.
 * Com cliente já existente, o Stripe só aceita guardar a morada/nome se customer_update o permitir.
 * Os códigos promocionais (PILOTO50) também se ligam sozinhos, com STRIPE_PROMO_CODES=true: não dependem do IVA.
 */
export function checkoutTaxParams(options: { enabled: boolean; existingCustomer: boolean }): Record<string, any> {
  if (!options.enabled) return {};
  return {
    automatic_tax: { enabled: true },
    tax_id_collection: { enabled: true },
    billing_address_collection: "required",
    allow_promotion_codes: true,
    ...(options.existingCustomer ? { customer_update: { address: "auto", name: "auto" } } : {}),
  };
}

/** Se a variável de ambiente liga uma opção ("true", "1", "sim"). */
export function envFlag(value: string | undefined): boolean {
  return ["true", "1", "sim", "yes"].includes(String(value || "").trim().toLowerCase());
}

/** Créditos de um período: as respostas mensais do plano (-1 = ilimitado). */
export function creditsForPlan(planId: PaidPlan): number {
  const monthly = PLANS[planId].monthlyResponses;
  return monthly === -1 ? 999999 : monthly;
}

const toMs = (value: Date | string | null | undefined): number | null => {
  if (!value) return null;
  const ms = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return Number.isFinite(ms) ? ms : null;
};

export interface BillingUserSnapshot {
  subscriptionPlan?: string | null;
  stripeSubscriptionId?: string | null;
  stripeCustomerId?: string | null;
  currentPeriodStart?: Date | string | null;
  currentPeriodEnd?: Date | string | null;
  creditsUsedThisPeriod?: number | null;
}

export interface SubscriptionSnapshot {
  id: string;
  customerId: string;
  /** Segundos (como o Stripe envia). */
  currentPeriodStart?: number | null;
  currentPeriodEnd?: number | null;
}

// Um só tipo de resultado (sem strictNullChecks, uniões discriminadas não estreitam).
export interface SubscriptionSyncResult {
  skip: boolean;
  update?: Record<string, any>;
  planChanged?: boolean;
  creditsReset?: boolean;
}

/**
 * O que gravar no utilizador quando chega uma subscrição.
 * - Mesma subscrição, mesmo plano e mesmo período: nada a fazer (evento repetido).
 * - Subscrição nova, ou foi pedido reset (checkout/criação): créditos repostos ao valor do plano.
 * - Plano mudou a meio do mês, na mesma subscrição: os do plano novo, mais os dados à parte, menos os já gastos.
 * - Novo período (renovação mensal): créditos repostos.
 * - Outra alteração (ex.: estado do cartão): só atualiza os campos, não mexe nos créditos.
 */
export function computeSubscriptionSync(
  user: BillingUserSnapshot,
  sub: SubscriptionSnapshot,
  planId: PaidPlan,
  /** givenCredits: respostas dadas à parte do plano neste período (bónus e acertos do backoffice). */
  options: { resetCreditsOnPlanChange?: boolean; givenCredits?: number } = {},
  now: Date = new Date(),
): SubscriptionSyncResult {
  const periodStart = sub.currentPeriodStart
    ? new Date(sub.currentPeriodStart * 1000)
    : user.currentPeriodStart ? new Date(user.currentPeriodStart) : undefined;
  const periodEnd = sub.currentPeriodEnd
    ? new Date(sub.currentPeriodEnd * 1000)
    : user.currentPeriodEnd ? new Date(user.currentPeriodEnd) : undefined;

  const existingEndMs = toMs(user.currentPeriodEnd);
  const newEndMs = periodEnd ? periodEnd.getTime() : null;
  const planChanged = user.subscriptionPlan !== planId;
  const periodChanged = existingEndMs !== null && newEndMs !== null && existingEndMs !== newEndMs;

  if (
    user.stripeSubscriptionId === sub.id &&
    !planChanged &&
    existingEndMs !== null &&
    newEndMs !== null &&
    existingEndMs === newEndMs
  ) {
    return { skip: true };
  }


  const update: Record<string, any> = {
    selectedPlan: planId,
    subscriptionPlan: planId,
    stripeCustomerId: user.stripeCustomerId || sub.customerId,
    stripeSubscriptionId: sub.id,
    currentPeriodStart: periodStart,
    currentPeriodEnd: periodEnd,
    updatedAt: now,
  };

  const creditsReset = planChanged || !!options.resetCreditsOnPlanChange || periodChanged;
  const midPeriodChange = planChanged && !options.resetCreditsOnPlanChange && !periodChanged
    && existingEndMs !== null && user.stripeSubscriptionId === sub.id;
  if (midPeriodChange) {
    update.credits = Math.max(0, creditsForPlan(planId) + (options.givenCredits || 0) - Number(user.creditsUsedThisPeriod || 0));
  } else if (creditsReset) {
    update.credits = creditsForPlan(planId);
    update.creditsUsedThisPeriod = 0;
  }
  return { skip: false, update, planChanged, creditsReset };
}

/**
 * RJ-3.2: o que o estado de uma subscrição do Stripe significa para o acesso.
 * - active / trialing: plano ativo;
 * - past_due: pagamento falhou, o Stripe está a tentar de novo -> mantém o plano (período de graça);
 * - incomplete: primeiro pagamento ainda por confirmar -> mantém o que o cliente já tinha (não dá o plano);
 * - canceled / unpaid / incomplete_expired / paused: perde o plano.
 */
export function subscriptionAccess(status: string | null | undefined): "active" | "grace" | "pending" | "revoke" {
  switch (String(status || "")) {
    case "active":
    case "trialing":
      return "active";
    case "past_due":
      return "grace";
    case "incomplete":
      return "pending";
    case "canceled":
    case "unpaid":
    case "incomplete_expired":
    case "paused":
      return "revoke";
    default:
      return "active";
  }
}

/** Subscrição cancelada: passa ao plano Gratuito (RJ-13.7), com as 15 respostas do mês. */
export function subscriptionDeletedUpdate(now: Date = new Date()) {
  // RJ-13.7: ao acabar a subscrição a conta passa ao plano Gratuito (15 respostas por mês), em vez de
  // ficar sem plano e sem respostas.
  return {
    selectedPlan: "trial",
    subscriptionPlan: "trial",
    stripeSubscriptionId: null,
    credits: PLANS.trial.monthlyResponses,
    creditsUsedThisPeriod: 0,
    currentPeriodStart: now,
    currentPeriodEnd: nextMonthlyRenewal(now),
    updatedAt: now,
  };
}

/**
 * Idempotência do webhook (RJ-3.1): um evento já registado volta a ser processado?
 * - processado: não;
 * - a ser processado há menos de 5 minutos: não (outro pedido trata dele);
 * - falhou, ou ficou preso mais de 5 minutos: sim (o Stripe está a repetir).
 */
export function decideWebhookReplay(
  prev: { status?: string | null; receivedAt?: Date | string | null } | undefined,
  nowMs: number = Date.now(),
): "skip" | "retry" {
  if (!prev) return "retry";
  if (prev.status === "processed") return "skip";
  if (prev.status === "processing") {
    const receivedMs = toMs(prev.receivedAt);
    const stuck = receivedMs === null || nowMs - receivedMs > 5 * 60000;
    return stuck ? "retry" : "skip";
  }
  return "retry";
}

/** Campos a gravar ao aceitar uma resposta (com ou sem edição do texto). */
export function buildAcceptUpdate(
  response: { responseText: string; originalResponseText?: string | null; editCount?: number | null },
  editedText: unknown,
  now: Date = new Date(),
) {
  const edited = typeof editedText === "string" ? editedText.trim() : "";
  const isEdited = !!edited && edited !== response.responseText;
  const update: Record<string, any> = {
    approvalStatus: isEdited ? "edited" : "approved",
    approvedAt: now,
  };
  if (isEdited) {
    update.responseText = edited;
    update.originalResponseText = response.originalResponseText || response.responseText;
    update.editCount = (response.editCount || 0) + 1;
  }
  return { update, isEdited };
}

/** Custo de aceitar uma resposta: o gravado na resposta, nunca menos de 1. */
export function acceptCost(creditsUsed: number | null | undefined): number {
  const n = Number(creditsUsed);
  return Number.isInteger(n) && n >= 1 ? n : 1;
}

/**
 * Descrição do movimento de créditos ao aceitar uma resposta (Faturação e backoffice).
 * Antes usava `responseType`, que nunca era gravado, e todos os movimentos ficavam
 * «Resposta aceite (unknown)». Agora diz a plataforma da avaliação.
 */
export function acceptChargeDescription(input: { platform?: string | null; memberEmail?: string | null }): string {
  const key = String(input.platform || "").trim().toLowerCase();
  const label = key ? PLATFORM_LABELS[key] || (key.charAt(0).toUpperCase() + key.slice(1)).replace(/_/g, " ") : "";
  const by = input.memberEmail ? ` por ${input.memberEmail}` : "";
  return `Resposta aceite${label ? ` (${label})` : ""}${by}`;
}

// ---------------------------------------------------------------------------------------------
// Língua das páginas do Stripe (pagamento e portal do cliente). Sem isto o Stripe usa a língua
// do navegador, que pode não ser a escolhida na app. Atenção: no Checkout do Stripe, "pt" mostra
// português do Brasil (docs.stripe.com/js/appendix/supported_locales); não há português de
// Portugal no Checkout. No portal do cliente não está documentado qual das variantes aparece.
// Por isso, em português usa-se "auto" (a língua do telemóvel ou do navegador), por decisão do
// Luís (15/12/2026); inglês e espanhol ficam fixos na língua da app.
// ---------------------------------------------------------------------------------------------
export type StripeLocale = "auto" | "en" | "es";

export function stripeLocale(lang: unknown): StripeLocale {
  return lang === "en" ? "en" : lang === "es" ? "es" : "auto";
}

/** Já paga (ou tem um pagamento em atraso): muda de plano no portal da Stripe, não compra outra vez. */
export function hasSubscription(user: { stripeSubscriptionId?: string | null; stripeCustomerId?: string | null; subscriptionStatus?: string | null } | undefined): boolean {
  return !!user?.stripeSubscriptionId && !!user.stripeCustomerId && !["canceled", "incomplete_expired"].includes(user.subscriptionStatus || "");
}

/**
 * RJ-13.7 (revisão do #193): um evento de cancelamento só passa a conta ao Gratuito se for a subscrição atual.
 * Sem subscrição gravada e já no Gratuito, um evento repetido ou fora de ordem não pode voltar a dar
 * as 15 respostas (antes dava 0, e repetir não fazia mal).
 */
export function revokesToFree(user: { stripeSubscriptionId?: string | null; subscriptionPlan?: string | null }, subscriptionId: string): boolean {
  if (user.stripeSubscriptionId) return user.stripeSubscriptionId === subscriptionId;
  return (user.subscriptionPlan || "trial") !== "trial";
}
