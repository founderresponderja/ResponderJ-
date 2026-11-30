
import type { Express } from "express";
import { genAIConfig, mainModel } from "./services/genai-client.js";
import { acceptCost, buildAcceptUpdate } from "./services/billing-logic.js";
import { storage } from "./storage.js";
import { realBusinessName } from "../shared/business-name.js";
import { registerRouteGroups } from "./utils/route-registration.js";
import { recordAppError } from "./services/error-tracking.js";
import { setupAuth, requireAuth, requireFeature } from "./auth.js";
import { 
  applySecurity, 
  authRateLimit, 
  apiRateLimit, 
  adminRateLimit, 
  generateRateLimit 
} from "./middleware/security.js";
import { 
  legalComplianceHeaders,
  updateCookieConsent, 
  getCookieConfigurations
} from "./middleware/gdpr-compliance.js";
import { trialRateLimit } from "./middleware/trial-rate-limiting.js";
import { 
  isAdminMiddleware,
  isSuperAdminMiddleware, 
  isAgencyOwnerMiddleware
} from './middleware/auth.js';

// Import services dynamically to avoid circular dependencies issues on startup
import { emailService } from "./services/email-service.js";
import { onboardingEmailService } from "./services/onboarding-email.js";
import { trialService } from "./services/trial-service.js";
import { referralService } from "./services/referral-service.js";

// Route imports
import landingPageRoutes from "./routes/admin/landing-page.js";
import { registerSecurityDashboardRoutes } from "./routes/security-dashboard.js";
import { registerSystemRoutes } from "./routes/system.js";
import { setupEmailSequenceRoutes } from './routes/email-sequence.js';
import { registerAnalyticsRoutes } from "./routes/analytics.js"; 
import { registerApiKeysGuideRoutes } from "./routes/api-keys-guide.js"; 
import { registerAutomationRoutes } from "./routes/automation.js"; 
import { registerBillingRoutes } from "./routes/billing.js"; 
import { registerContentRoutes } from "./routes/content.js"; 
import { registerCorporateSocialRoutes } from "./routes/corporate-social.js";
import { registerCriticalSystemsRoutes } from "./routes/critical-systems.js";
import reviewsRouter from "./routes/reviews.js";
import reviewsAiRouter from "./routes/reviews-ai.js";
import inboxRouter from "./routes/inbox.js";
import qualityFeedbackRouter from "./routes/quality-feedback.js";
import errorRoutes from "./routes/errors.js";
import sofiaChatRoutes from "./routes/ai-chat.js"; // NEW IMPORT
import platformIntegrationsRoutes from "./routes/platform-integrations.js";
import accountRoutes from "./routes/account.js";
import consentRoutes from "./routes/consents.js";
import sofiaRoutes from "./routes/sofia.js";
import incidentRoutes from "./routes/incidents.js";
import complaintRoutes from "./routes/complaints.js";
import reviewRequestRoutes from "./routes/review-requests.js";
import aiVisibilityRoutes from "./routes/ai-visibility.js";
import extensionRoutes from "./routes/extension.js";
import socialRoutes from "./routes/social.js";
import pushRoutes from "./routes/push.js";

import { db } from "./db.js";
import { users, establishments, reviews, responses, socialPlatformConnections, agencyMembers, agencies } from "../shared/schema.js";
import { and, desc, eq, gte, inArray, ne, sql } from "drizzle-orm";

import Stripe from "stripe";
import crypto from "crypto";
import process from "process";

// Initialize Stripe
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || "your-stripe-secret-key", {
  apiVersion: "2025-07-30.basil" as any, 
});

// Setup ONLY authentication routes - called BEFORE Vite setup
export async function setupAuthRoutes(app: any): Promise<void> {
  console.log('🔐 Setting up auth routes BEFORE Vite...');
  
  // Rate Limiting
  try {
    const { smartRateLimit } = await import('./middleware/rate-limiting.js');
    app.use(smartRateLimit);
  } catch (e) {
    console.warn("Middleware rate-limiting não encontrado, ignorando.");
  }
  
  // Auth middleware
  setupAuth(app);

  app.get('/login', (req: any, res: any) => res.redirect(302, '/auth'));
  app.get('/register', (req: any, res: any) => res.redirect(302, '/auth'));
  app.get('/home', (req: any, res: any) => res.redirect(302, '/'));
}

export async function registerRoutes(app: any): Promise<void> {
  app.use(legalComplianceHeaders);
  // Filtro de "SQL injection" por padrões de texto removido a 18/11/2026: bloqueava pedidos
  // legítimos (o regresso da autorização Google com "--" no código; reviews com "#", aspas ou
  // palavras como "update"). A proteção real é usar sempre consultas com parâmetros (Drizzle),
  // sem nunca juntar texto do utilizador ao SQL — confirmado no código.
  
  // SOFIA AI CHAT ROUTE
  app.use("/api/ai", sofiaChatRoutes);
  app.use("/api/platforms", platformIntegrationsRoutes);
  // RJ-7.1: exportação e apagamento dos dados pessoais (RGPD).
  app.use("/api/account", accountRoutes);
  // RJ-7.2: registo de consentimentos (termos, privacidade, cookies) com a versão aceite.
  app.use("/api/consents", consentRoutes);
  // RJ-5.7: Sofia dentro da app (com sessão, ferramentas por perfil e avisos).
  app.use("/api/sofia", sofiaRoutes);
  // RJ-5.6: reporte de erros.
  app.use("/api/incidents", incidentRoutes);
  app.use("/api/complaints", complaintRoutes); // RJ-13.1
  app.use("/api/review-requests", reviewRequestRoutes); // RJ-16.3 (inclui a página pública, sem sessão)
  app.use("/api/ai-visibility", aiVisibilityRoutes); // RJ-16.4 Visibilidade na IA (só Gemini)
  app.use("/api/push", pushRoutes); // RJ-11.4 (token do telemóvel para notificações)
  app.use("/api/social", socialRoutes); // Módulo Social (gerar textos e imagens para as redes)
  app.use("/api/extension", extensionRoutes); // RJ-13.3 (a extensão usa chave própria, não a sessão)
  
  // Exceções antigas retiradas a 30/11/2026: /api/suggestions (não montada) e emails de teste
  // em /api/auth/login|register (o login é só pelo Clerk desde a RJ-1.2).
  app.use(applySecurity);

  const requireAdmin = (req: any, res: any, next: any) => {
    if (!req.user?.isAdmin) {
      return res.status(403).json({ message: "Acesso negado - Apenas administradores" });
    }
    next();
  };
  
  app.post('/api/cookie-consent', updateCookieConsent);
  app.get('/api/cookie-configurations', getCookieConfigurations);
  
  app.post('/api/contact', async (req: any, res: any) => {
    try {
      const { name, email, message } = req.body;
      if (!name?.trim() || !email?.trim() || !message?.trim()) {
        return res.status(400).json({ message: "Campos obrigatórios em falta" });
      }

      console.log('📧 Contacto recebido:', { name, email, message });
      
      res.status(200).json({
        message: "Mensagem enviada com sucesso",
        received: true
      });
    } catch (error) {
      res.status(500).json({ message: "Erro interno do servidor" });
    }
  });

  await registerRouteGroups([
    { name: "admin/landing-page", register: async () => {
      const landingPageRoutes = (await import('./routes/admin/landing-page.js')).default;
      app.use('/api/admin/landing-page', requireAuth, requireAdmin, landingPageRoutes);
    } },
    { name: "admin/content", register: async () => {
      const adminContentRoutes = (await import("./routes/admin/content.js")).default;
      app.use("/api/admin/content", requireAuth, requireAdmin, adminContentRoutes);
    } },
  ], reportRouteFailure);

  // Invitation Routes
  app.get('/api/invitations/:token', async (req: any, res: any) => {
    try {
      const invite = await storage.getAgencyInvitationByToken(req.params.token);
      if (!invite) return res.status(404).json({ message: "Convite inválido ou expirado" });
      res.json(invite);
    } catch (e) {
      res.status(500).json({ message: "Erro ao validar convite" });
    }
  });

  app.post('/api/invitations/:token/accept', requireAuth, async (req: any, res: any) => {
    try {
      // Only the invited person may accept: the logged-in (Clerk-verified) email must match.
      const invite = await storage.getAgencyInvitationByToken(req.params.token);
      if (!invite) return res.status(404).json({ message: "Convite inválido ou expirado" });
      if (String(invite.email || "").toLowerCase() !== String(req.user.email || "").toLowerCase()) {
        return res.status(403).json({ message: "Este convite é para outro email." });
      }
      await storage.acceptAgencyInvitation(req.params.token, req.user.id);
      res.json({ success: true, message: "Convite aceite com sucesso" });
    } catch (e: any) {
      res.status(e?.status || 400).json({ message: e.message || "Erro ao aceitar convite" });
    }
  });


  // RJ-5.3 (Equipa): gestor da agência = dono (agencies.owner_id) ou membro com papel "admin".
  // Um cliente do plano Agência sem agência criada recebe uma automaticamente na primeira vez.
  const requireAgencyManager = async (req: any, res: any, next: any) => {
    try {
      const user = req.user;
      // RJ-5.5: um membro corre como o dono (req.user = dono); quem decide é o próprio membro.
      if (req.member) {
        const { canManageTeam } = await import("./middleware/member-rules.js");
        if (canManageTeam({ isOwner: false, memberRole: req.memberRole })) return next();
        return res.status(403).json({ message: "Só o dono ou um administrador da agência pode gerir a equipa." });
      }
      let agencyId = user.agencyId ? Number(user.agencyId) : null;
      if (!agencyId) {
        const [agency] = await db.insert(agencies).values({
          name: user.companyName || `Agência de ${user.firstName || user.email}`,
          ownerId: user.id,
        }).returning();
        await db.insert(agencyMembers).values({ agencyId: agency.id, userId: user.id, role: "admin", status: "active", joinedAt: new Date() });
        await storage.updateUser(user.id, { agencyId: agency.id, isAgencyOwner: true } as any);
        user.agencyId = agency.id;
        agencyId = agency.id;
      }
      const [agency] = await db.select().from(agencies).where(eq(agencies.id, agencyId));
      const [membership] = await db.select().from(agencyMembers).where(and(
        eq(agencyMembers.agencyId, agencyId), eq(agencyMembers.userId, Number(user.id)), eq(agencyMembers.status, "active"),
      ));
      if (agency?.ownerId === Number(user.id) || membership?.role === "admin") return next();
      return res.status(403).json({ message: "Só o dono ou um administrador da agência pode gerir a equipa." });
    } catch (error: any) {
      console.error("[agency] requireAgencyManager failed:", error?.message);
      return res.status(500).json({ message: "Erro ao verificar a agência." });
    }
  };

  // Agency Management
  app.get('/api/agency/members', requireAuth, requireFeature("hasClientManagement"), requireAgencyManager, async (req: any, res: any) => {
    try {
      const user = req.user;
      if (!user.agencyId) return res.status(400).json({ message: "Utilizador não pertence a uma agência" });
      
      // A mesma pessoa aparece uma só vez (havia linhas repetidas de convites aceites duas vezes).
      const seen = new Set<number>();
      const members = (await storage.getAgencyMembers(user.agencyId)).filter((m: any) => {
        if (m.userId == null) return true;
        if (seen.has(Number(m.userId))) return false;
        seen.add(Number(m.userId));
        return true;
      });
      
      const invitationsResult = await db.execute(sql`
        SELECT * FROM agency_invitations 
        WHERE agency_id = ${user.agencyId} AND status = 'pending' AND expires_at > NOW()
      `);
      
      const invitations = invitationsResult.rows.map((inv: any) => ({
        id: `invite-${inv.id}`,
        email: inv.email,
        role: inv.role,
        status: 'pending',
        joinedAt: inv.created_at,
        user: null
      }));
      
      res.json([...members, ...invitations]);
    } catch (e: any) {
      res.status(500).json({ message: e.message || "Erro ao obter membros" });
    }
  });

  app.post('/api/agency/invite-member', requireAuth, requireFeature("hasClientManagement"), requireAgencyManager, async (req: any, res: any) => {
    try {
      const { email, role } = req.body;
      const user = req.user;
      if (!user.agencyId) return res.status(400).json({ message: "Utilizador não pertence a uma agência" });

      const cleanEmail = String(email || "").trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return res.status(400).json({ message: "Email inválido" });
      // Os convites são sempre para "membro"; tornar alguém administrador faz-se depois, na lista da equipa.
      void role;
      const safeRole = "member";

      // RJ-2.4: limite de utilizadores do plano (shared/plans.ts), contando o dono.
      // Contam pessoas distintas (o dono incluído) e convites ainda pendentes; não se repetem convites.
      const { PLANS } = await import("../shared/plans.js");
      const { canInvite } = await import("./services/agency-invite-logic.js");
      const [members, memberEmails, invites] = await Promise.all([
        storage.getAgencyMembers(user.agencyId),
        storage.getAgencyMemberEmails(user.agencyId),
        storage.getAgencyInvitations(user.agencyId),
      ]);
      const check = canInvite(cleanEmail, members, memberEmails, invites, PLANS.agency.users);
      if (!check.ok) return res.status(check.status).json({ message: check.message });

      const invite = await storage.inviteAgencyMember(user.agencyId, cleanEmail, safeRole, user.id);

      // RJ-5.3: o convite passa a ser mesmo enviado por email (antes só ficava na base de dados).
      const { sendMail } = await import("./services/mailer.js");
      const appUrl = process.env.APP_BASE_URL || "https://www.responderja.pt";
      const mail = await sendMail({
        to: cleanEmail,
        subject: "Convite para a equipa no Responder Já",
        text: `Olá,\n\n${user.firstName || user.email} convidou-te para a equipa da agência no Responder Já.\n\nPara aceitar, abre este link e entra (ou cria conta) com este email (${cleanEmail}):\n${appUrl}/convite/${invite.token}\n\nO convite é válido durante 7 dias.`,
      });

      res.json({ message: mail.ok ? "Convite enviado por email" : "Convite criado, mas o email não foi enviado", invite: { id: invite.id, email: invite.email, role: invite.role, expiresAt: invite.expiresAt }, emailSent: mail.ok });
    } catch (e: any) {
      res.status(500).json({ message: e.message || "Erro ao enviar convite" });
    }
  });

  app.patch('/api/agency/members/:memberId', requireAuth, requireFeature("hasClientManagement"), requireAgencyManager, async (req: any, res: any) => {
    try {
      const { memberId } = req.params;
      const user = req.user;
      if (!user.agencyId) return res.status(400).json({ message: "Utilizador não pertence a uma agência" });

      // The member must belong to the caller's agency (RJ-1.7).
      const [member] = await db.select().from(agencyMembers).where(and(
        eq(agencyMembers.id, Number(memberId)),
        eq(agencyMembers.agencyId, Number(user.agencyId)),
      )).limit(1);
      if (!member) return res.status(404).json({ message: "Membro não encontrado" });

      // Only these fields may be changed; agencyId/userId are never taken from the request.
      const body = req.body || {};
      const updates: Record<string, any> = {};
      if (body.role !== undefined) {
        if (!["admin", "member"].includes(String(body.role))) {
          return res.status(400).json({ message: "Função inválida" });
        }
        updates.role = String(body.role);
      }
      if (body.status !== undefined) {
        if (!["active", "pending", "suspended"].includes(String(body.status))) {
          return res.status(400).json({ message: "Estado inválido" });
        }
        updates.status = String(body.status);
      }
      if (body.permissions !== undefined) {
        updates.permissions = typeof body.permissions === "string" ? body.permissions : JSON.stringify(body.permissions);
      }
      if (Object.keys(updates).length === 0) return res.json(member);

      const updatedMember = await storage.updateAgencyMember(member.id, updates);
      res.json(updatedMember);
    } catch (e: any) {
      res.status(500).json({ message: e.message || "Erro ao atualizar membro" });
    }
  });

  app.get('/api/agency/delegations', requireAuth, requireFeature("hasClientManagement"), requireAgencyManager, async (req: any, res: any) => {
    try {
      const user = req.user;
      if (!user.agencyId) return res.status(400).json({ message: "Utilizador não pertence a uma agência" });
      
      const delegations = await storage.getAgencyDelegations(user.agencyId);
      res.json(delegations);
    } catch (e: any) {
      res.status(500).json({ message: e.message || "Erro ao obter delegações" });
    }
  });

  app.post('/api/agency/delegate-admin', requireAuth, requireFeature("hasClientManagement"), requireAgencyManager, async (req: any, res: any) => {
    try {
      const user = req.user;
      const { userId, type, days } = req.body;
      
      if (!user.agencyId) return res.status(400).json({ message: "Utilizador não pertence a uma agência" });

      const delegation = await storage.createAgencyDelegation({
        agencyId: user.agencyId,
        delegatedBy: user.id,
        delegatedTo: userId,
        type,
        days: type === 'temporary' ? parseInt(days) : null,
        permissions: ['admin']
      });

      res.json(delegation);
    } catch (e: any) {
      res.status(500).json({ message: e.message || "Erro ao delegar administração" });
    }
  });

  // RJ-5.8: clientes (negócios) da agência. Ver: todos da equipa; criar, editar e remover: dono ou administrador.
  const requireAgencyPlanUser = async (req: any, res: any) => {
    const user = await storage.getUser(Number(req.user?.id));
    if (!user) { res.status(404).json({ message: "Utilizador não encontrado." }); return null; }
    if (user.selectedPlan !== 'agency' && user.subscriptionPlan !== 'agency') {
      res.status(403).json({ message: "Disponível apenas no plano Agência." }); return null;
    }
    return user;
  };

  app.get('/api/agency/clients', requireAuth, requireFeature("hasClientManagement"), async (req: any, res: any) => {
    try {
      const userId = Number(req.user?.id);
      if (!(await requireAgencyPlanUser(req, res))) return;

      const clients = await db.select().from(establishments)
        .where(eq(establishments.userId, userId))
        .orderBy(establishments.createdAt);

      const withPlatforms = await Promise.all(clients.map(async (c) => {
        const connections = await db.select().from(socialPlatformConnections)
          .where(and(
            eq(socialPlatformConnections.userId, userId),
            eq(socialPlatformConnections.establishmentId, c.id),
            eq(socialPlatformConnections.status, "connected"),
          ));
        return {
          ...c,
          connectedPlatforms: connections.map((p) => p.platform),
        };
      }));

      res.json(withPlatforms);
    } catch (error) {
      res.status(500).json({ message: "Erro ao carregar clientes de agência" });
    }
  });

  app.post('/api/agency/clients', requireAuth, requireFeature("hasClientManagement"), requireAgencyManager, async (req: any, res: any) => {
    try {
      const userId = Number(req.user?.id);
      if (!(await requireAgencyPlanUser(req, res))) return;
      const { validateClientInput, canAddClient } = await import("./services/agency-client-logic.js");
      const { PLANS } = await import("../shared/plans.js");

      const countResult = await db.select({ count: sql<number>`count(*)` })
        .from(establishments)
        .where(eq(establishments.userId, userId));
      const limit = canAddClient(Number(countResult[0]?.count || 0), PLANS.agency.maxEstablishments);
      if (!limit.ok) return res.status(400).json({ message: limit.message });

      const check = validateClientInput(req.body || {});
      if (!check.ok) return res.status(400).json({ message: check.message });

      const [created] = await db.insert(establishments).values({
        userId,
        name: check.values!.name!,
        logoUrl: check.values!.logoUrl ?? null,
        type: check.values!.type ?? null,
        brandTone: check.values!.brandTone,
        responseGuidelines: check.values!.responseGuidelines ?? null,
        platformIds: [],
      }).returning();

      res.json({ ...created, connectedPlatforms: [] });
    } catch (error) {
      res.status(500).json({ message: "Erro ao criar negócio da agência" });
    }
  });

  app.patch('/api/agency/clients/:clientId', requireAuth, requireFeature("hasClientManagement"), requireAgencyManager, async (req: any, res: any) => {
    try {
      const userId = Number(req.user?.id);
      const clientId = Number(req.params.clientId);
      const { validateClientInput } = await import("./services/agency-client-logic.js");
      const check = validateClientInput(req.body || {}, true);
      if (!check.ok) return res.status(400).json({ message: check.message });

      const [client] = await db.select().from(establishments).where(and(
        eq(establishments.id, clientId),
        eq(establishments.userId, userId),
      )).limit(1);
      if (!client) return res.status(404).json({ message: "Negócio não encontrado." });

      const [updated] = await db.update(establishments).set({
        ...check.values,
        updatedAt: new Date(),
      }).where(and(eq(establishments.id, clientId), eq(establishments.userId, userId))).returning();

      res.json(updated);
    } catch (error) {
      res.status(500).json({ message: "Erro ao atualizar negócio da agência" });
    }
  });

  // Remover apaga também as avaliações, respostas e ligações desse negócio (FK em cascata).
  app.delete('/api/agency/clients/:clientId', requireAuth, requireFeature("hasClientManagement"), requireAgencyManager, async (req: any, res: any) => {
    try {
      const userId = Number(req.user?.id);
      const clientId = Number(req.params.clientId);
      const { canRemoveClient } = await import("./services/agency-client-logic.js");

      const owned = await db.select({ id: establishments.id }).from(establishments).where(eq(establishments.userId, userId));
      if (!owned.some((e) => e.id === clientId)) return res.status(404).json({ message: "Negócio não encontrado." });
      const check = canRemoveClient(owned.length);
      if (!check.ok) return res.status(400).json({ message: check.message });

      await db.delete(establishments).where(and(eq(establishments.id, clientId), eq(establishments.userId, userId)));
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ message: "Erro ao remover negócio da agência" });
    }
  });

  app.get('/api/agency/overview', requireAuth, requireFeature("hasClientManagement"), async (req: any, res: any) => {
    try {
      const userId = Number(req.user?.id);
      const monthStart = new Date();
      monthStart.setDate(1);
      monthStart.setHours(0, 0, 0, 0);
      const weekStart = new Date();
      weekStart.setDate(weekStart.getDate() - 7);

      const clients = await db.select().from(establishments).where(eq(establishments.userId, userId)).limit(5);
      const rows = await Promise.all(clients.map(async (client) => {
        const clientReviews = await db.select().from(reviews).where(eq(reviews.establishmentId, client.id));
        const pendingReviews = clientReviews.filter((r) => !r.sentiment || r.sentiment === 'neutral').length;
        const avgRating = clientReviews.length
          ? (clientReviews.reduce((acc, item) => acc + Number(item.rating || 0), 0) / clientReviews.length)
          : 0;

        const thisWeekResponses = await db.select().from(responses).where(and(
          eq(responses.userId, userId),
          gte(responses.createdAt, weekStart),
        ));
        const thisWeekCount = thisWeekResponses.filter((r) => {
          const rev = clientReviews.find((cr) => cr.id === r.reviewId);
          return !!rev;
        }).length;

        const connected = await db.select().from(socialPlatformConnections).where(and(
          eq(socialPlatformConnections.userId, userId),
          eq(socialPlatformConnections.establishmentId, client.id),
          eq(socialPlatformConnections.status, "connected"),
        ));

        return {
          clientId: client.id,
          clientName: client.name,
          logoUrl: client.logoUrl,
          pendingReviews,
          averageRating: Number(avgRating.toFixed(2)),
          responsesThisWeek: thisWeekCount,
          connectedPlatforms: connected.map((c) => c.platform),
        };
      }));

      res.json({
        month: monthStart.toISOString(),
        totalClients: clients.length,
        clients: rows,
      });
    } catch (error) {
      res.status(500).json({ message: "Erro ao gerar overview da agência" });
    }
  });

  app.get('/api/auth/user', requireAuth, async (req: any, res: any) => {
    try {
      const userId = req.user.id;
      const user = await storage.getUser(userId);
      if (!user) return res.status(404).json({ message: "User not found" });
      
      const mappedUser = {
        ...user,
        isAdmin: user.isAdmin || false,
        isSuperAdmin: user.isSuperAdmin || false
      };
      res.json(mappedUser);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch user" });
    }
  });

  app.get('/api/user/stats', requireAuth, async (req: any, res: any) => {
    try {
      const userId = req.user.id;
      const user = await storage.getUser(userId);
      if (!user) return res.status(404).json({ message: "User not found" });

      const stats = {
        availableCredits: user.credits || 0,
        totalResponsesGenerated: 0,
        creditsUsedThisMonth: 0,
        lastActivityDate: new Date().toISOString(),
        planStatus: user.selectedPlan || 'free',
        isTrialActive: (user as any).isTrialActive || false
      };
      res.json(stats);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch user stats" });
    }
  });

  // Trial System
  app.get('/api/trial/status', requireAuth, async (req: any, res: any) => {
    try {
      const userId = req.user?.id;
      const status = await trialService.getTrialStatus(userId);
      res.json(status);
    } catch (error) {
      res.status(500).json({ error: 'Erro ao obter status do trial' });
    }
  });

  app.post('/api/trial/start', requireAuth, async (req: any, res: any) => {
    try {
      const userId = req.user?.id;
      const success = await trialService.startTrial(userId);
      res.json({ success, message: success ? 'Trial iniciado!' : 'Erro' });
    } catch (error) {
      res.status(500).json({ error: 'Erro ao iniciar trial' });
    }
  });

  // Business Profile
  app.get('/api/business-profile', requireAuth, async (req: any, res: any) => {
    try {
      const userId = req.user?.id;
      const establishmentId = req.query.establishmentId ? Number(req.query.establishmentId) : undefined;
      if (establishmentId) {
        const [profileById] = await db.select().from(establishments).where(and(
          eq(establishments.id, establishmentId),
          eq(establishments.userId, Number(userId)),
        )).limit(1);
        return res.json(profileById);
      }
      const profile = await storage.getBusinessProfile(userId);
      res.json(profile);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch business profile" });
    }
  });

  app.post('/api/business-profile', requireAuth, async (req: any, res: any) => {
    try {
      const userId = req.user?.id;
      const establishmentId = req.body?.establishmentId ? Number(req.body.establishmentId) : undefined;
      if (establishmentId) {
        const [existing] = await db.select().from(establishments).where(and(
          eq(establishments.id, establishmentId),
          eq(establishments.userId, Number(userId)),
        )).limit(1);
        if (!existing) return res.status(404).json({ message: "Negócio não encontrado." });
        const [updated] = await db.update(establishments).set({
          ...req.body,
          updatedAt: new Date(),
        }).where(eq(establishments.id, establishmentId)).returning();
        return res.json(updated);
      }
      const profileData = { ...req.body, userId: Number(userId) };
      const profile = await storage.createBusinessProfile(profileData as any);
      res.json(profile);
    } catch (error) {
      res.status(500).json({ message: "Failed to create business profile" });
    }
  });

  // Generate Response
  app.post('/api/generate-response', requireAuth, trialRateLimit, generateRateLimit, async (req: any, res: any) => {
    try {
      const userId = req.user?.id;
      const { platform, originalMessage, tone, businessProfileId, responseType, extraInstructions, language } = req.body;
      const effectiveGeminiModel = mainModel();
      console.log("[generate-response] request", {
        userId,
        platform,
        ai: genAIConfig().description,
        geminiModel: effectiveGeminiModel,
      });

      const user = await storage.getUser(userId);
      if (!user || user.credits < 1) {
        return res.status(400).json({ message: "Créditos insuficientes" });
      }

      // Opcional reviewId — quando vem da Inbox, linkar a response à review.
      // Posse: a review tem de pertencer a um dos estabelecimentos do utilizador
      // (antes só se via o primeiro estabelecimento, e quem tem 2 recebia 404 no segundo).
      const reviewIdRaw = req.body.reviewId;
      let reviewIdInt: number | undefined;
      let reviewEstablishment: any = null;
      let reviewAuthorName: string | null = null;
      if (reviewIdRaw != null) {
        reviewIdInt = Number(reviewIdRaw);
        if (!Number.isInteger(reviewIdInt) || reviewIdInt <= 0) {
          return res.status(400).json({ message: "reviewId inválido" });
        }
        const [owned] = await db
          .select({ establishment: establishments, authorName: reviews.authorName })
          .from(reviews)
          .innerJoin(establishments, eq(reviews.establishmentId, establishments.id))
          .where(and(eq(reviews.id, reviewIdInt), eq(establishments.userId, Number(userId))))
          .limit(1);
        if (!owned) {
          return res.status(404).json({ message: "Review não encontrada" });
        }
        reviewEstablishment = owned.establishment;
        reviewAuthorName = owned.authorName || null;
        const [existing] = await db
          .select({ id: responses.id })
          .from(responses)
          .where(and(
            eq(responses.reviewId, reviewIdInt),
            ne(responses.approvalStatus, 'discarded'),
          ))
          .limit(1);
        if (existing) {
          return res.status(409).json({
            message: "Esta review já tem uma resposta activa",
            responseId: existing.id,
          });
        }
      }

      // Contexto do negócio: o estabelecimento da review, se houver; senão o perfil do utilizador.
      const businessProfile = reviewEstablishment
        || (businessProfileId ? await storage.getBusinessProfile(userId) : null);
      const { aiResponseService } = await import("./services/ai-response-service.js");

      const businessContext = {
        businessName: realBusinessName(businessProfile?.name),
        businessType: businessProfile?.type,
        businessDescription: businessProfile?.responseGuidelines,
      };

      const aiResult = await aiResponseService.generateResponse({
        comment: originalMessage,
        platform: platform as any,
        tone: tone || "profissional",
        extraInstructions,
        businessContext,
        responseType: responseType || "resposta",
        customerName: reviewAuthorName,
        language: typeof language === "string" ? language : undefined,
      });
      console.log("[generate-response] aiResult received", {
        hasResponse: !!aiResult?.response,
        sentiment: aiResult?.sentiment,
        tokensUsed: aiResult?.tokensUsed,
      });

      const creditCost = aiResponseService.calculateCreditCost(aiResult.tokensUsed, platform);

      if (user.credits < creditCost) {
        return res.status(400).json({ message: "Créditos insuficientes" });
      }

      const responseData = {
        userId,
        ...(reviewIdInt !== undefined ? { reviewId: reviewIdInt } : {}),
        businessProfileId,
        platform,
        originalMessage,
        responseText: aiResult.response,
        originalResponseText: aiResult.response,
        tone: tone || "profissional",
        language: aiResult.detectedLanguage.language,
        creditsUsed: creditCost,
        aiModel: effectiveGeminiModel,
        // RJ-4.3: a tabela responses não tem colunas sentiment/keywords; antes eram passados
        // no objeto e o Drizzle deitava-os fora em silêncio. Ficam em learning_meta.
        learningMeta: {
          // RJ-5.5: quem gerou (membro da equipa ou o próprio dono).
          generatedBy: Number(req.member?.id || userId),
          sentiment: aiResult.sentiment,
          reviewKeywords: aiResult.keywords,
          seoKeywords: aiResult.seoKeywords || [],
          extraInstructions: extraInstructions || null,
        },
      };

      // Sub-fase 3.2: créditos só descontam no /api/responses/:id/accept.
      // Aqui apenas geramos e gravamos a resposta como pending.
      // A verificação inicial de créditos (linhas anteriores) garante que
      // só geramos para quem tem créditos suficientes — evita gastar
      // tokens Gemini desnecessariamente.

      let savedResponse;
      try {
        savedResponse = await storage.createAiResponse({
          ...responseData,
          approvalStatus: "pending",
          attemptsCount: 1,
        });
      } catch (createError) {
        console.error("[generate-response] createAiResponse failed:", createError);
        throw createError;
      }

      // NOTA: Não há createCreditTransaction aqui. A transação é registada
      // no endpoint /accept quando o utilizador confirma a resposta.

      // RJ-4.3: a review ligada fica com o sentimento lido do texto e os temas.
      if (reviewIdInt !== undefined) {
        await db.update(reviews)
          .set({ sentiment: aiResult.sentiment, keywords: aiResult.keywords })
          .where(eq(reviews.id, reviewIdInt))
          .catch((e: any) => console.warn("[generate-response] review sentiment update failed", e?.message));
      }

      res.json({
        ...savedResponse,
        sentiment: aiResult.sentiment,
        keywords: aiResult.keywords,
        tokensUsed: aiResult.tokensUsed,
        // creditsRemaining é o saldo actual do utilizador (sem decremento).
        creditsRemaining: user.credits,
      });
    } catch (error: any) {
      console.error("Erro na geração:", {
        message: error?.message,
        stack: error?.stack,
        raw: error,
      });
      res.status(500).json({
        message: "Falha na geração da resposta",
        error: error?.message || "unknown_error",
        stack: process.env.NODE_ENV !== "production" ? error?.stack : undefined,
        debug: {
          ai: genAIConfig().description,
          geminiModel: mainModel(),
        },
      });
    }
  });

  // POST /api/responses/:id/accept
  // Marca a resposta como aprovada e desconta crédito atomicamente.
  app.post('/api/responses/:id/accept', requireAuth, async (req: any, res: any) => {
    try {
      const responseId = Number(req.params.id);
      const userId = req.user?.id || req.user?.claims?.sub;

      if (!userId || !responseId) {
        return res.status(400).json({ message: "Invalid request" });
      }

      const response = await storage.getAiResponse(responseId);
      if (!response) {
        return res.status(404).json({ message: "Resposta não encontrada" });
      }
      if (Number(response.userId) !== Number(userId)) {
        return res.status(403).json({ message: "Não autorizado" });
      }

      if ((response.approvalStatus !== 'pending' && response.approvalStatus !== 'edited') || response.approvedAt) {
        return res.status(409).json({
          message: `Resposta já está em estado '${response.approvalStatus}'`
        });
      }

      const creditCost = acceptCost(response.creditsUsed);
      const { update: updateFields } = buildAcceptUpdate(response as any, req.body?.responseText);

      // RJ-6.3: estado, débito e movimento numa só transação (antes eram 3 passos soltos e
      // dois pedidos em paralelo cobravam duas vezes a mesma resposta).
      const result = await storage.acceptResponseAndCharge({
        responseId,
        userId: Number(userId),
        cost: creditCost,
        update: updateFields,
        description: `Resposta aceite (${response.responseType || 'unknown'})${req.member ? ` por ${req.member.email}` : ''}`,
      });
      if (!result.ok) {
        if (result.reason === "insufficient_credits") {
          return res.status(400).json({ message: "Créditos insuficientes", creditsRemaining: result.creditsRemaining });
        }
        return res.status(409).json({ message: "Esta resposta já foi aceite ou descartada." });
      }
      const updated = result.response;
      const deductResult = { creditsRemaining: result.creditsRemaining };

      return res.json({
        id: updated.id,
        approvalStatus: updated.approvalStatus,
        approvedAt: updated.approvedAt,
        creditsRemaining: deductResult.creditsRemaining,
        creditsUsed: creditCost,
      });
    } catch (error: any) {
      console.error('[/responses/:id/accept] error:', error);
      return res.status(500).json({ message: "Falha ao aceitar resposta" });
    }
  });

  // POST /api/responses/:id/discard
  // Marca a resposta como descartada (não desconta crédito;
  // preserva para futuro treino da IA).
  app.post('/api/responses/:id/discard', requireAuth, async (req: any, res: any) => {
    try {
      const responseId = Number(req.params.id);
      const userId = req.user?.id || req.user?.claims?.sub;

      if (!userId || !responseId) {
        return res.status(400).json({ message: "Invalid request" });
      }

      const response = await storage.getAiResponse(responseId);
      if (!response) {
        return res.status(404).json({ message: "Resposta não encontrada" });
      }
      if (Number(response.userId) !== Number(userId)) {
        return res.status(403).json({ message: "Não autorizado" });
      }

      if (response.approvalStatus !== 'pending' && response.approvalStatus !== 'edited') {
        return res.status(409).json({
          message: `Resposta já está em estado '${response.approvalStatus}'`
        });
      }

      const updated = await storage.updateAiResponse(responseId, {
        approvalStatus: 'discarded',
      });

      return res.json({
        id: updated.id,
        approvalStatus: updated.approvalStatus,
      });
    } catch (error: any) {
      console.error('[/responses/:id/discard] error:', error);
      return res.status(500).json({ message: "Falha ao descartar resposta" });
    }
  });

  // POST /api/responses/:id/regenerate
  // Gera nova versão da resposta. Limite de 3 tentativas (1 inicial + 2 refazeres).
  // Não desconta crédito — só substitui responseText e incrementa attemptsCount.
  app.post('/api/responses/:id/regenerate', requireAuth, async (req: any, res: any) => {
    try {
      const responseId = Number(req.params.id);
      const userId = req.user?.id || req.user?.claims?.sub;

      if (!userId || !responseId) {
        return res.status(400).json({ message: "Invalid request" });
      }

      const response = await storage.getAiResponse(responseId);
      if (!response) {
        return res.status(404).json({ message: "Resposta não encontrada" });
      }
      if (Number(response.userId) !== Number(userId)) {
        return res.status(403).json({ message: "Não autorizado" });
      }

      if (response.approvalStatus !== 'pending') {
        return res.status(409).json({
          message: `Não é possível regenerar resposta em estado '${response.approvalStatus}'`
        });
      }

      const currentAttempts = response.attemptsCount || 1;
      if (currentAttempts >= 3) {
        return res.status(409).json({
          message: "Limite de 3 tentativas atingido. Aceitar, editar ou descartar.",
          attemptsCount: currentAttempts,
        });
      }

      const user = await storage.getUser(userId);
      if (!user || user.credits < 1) {
        return res.status(400).json({ message: "Créditos insuficientes" });
      }

      const businessProfile = await storage.getBusinessProfile(userId).catch(() => null);
      const { aiResponseService } = await import("./services/ai-response-service.js");

      if (!response.originalMessage) {
        return res.status(409).json({
          message: "Não é possível regenerar — comentário original não foi guardado para esta resposta. Crie uma nova resposta.",
        });
      }

      // Nome de quem escreveu a review, para a nova versão também o usar.
      let regenAuthorName: string | null = null;
      if (response.reviewId) {
        const [rv] = await db.select({ authorName: reviews.authorName }).from(reviews)
          .where(eq(reviews.id, Number(response.reviewId))).limit(1);
        regenAuthorName = rv?.authorName || null;
      }

      const aiResult = await aiResponseService.generateResponse({
        customerName: regenAuthorName,
        comment: response.originalMessage,
        platform: 'google',
        tone: response.tone || 'profissional',
        extraInstructions: '',
        businessContext: {
          businessName: realBusinessName(businessProfile?.name),
          businessType: businessProfile?.type,
          businessDescription: businessProfile?.responseGuidelines,
        },
        responseType: response.responseType || 'resposta',
      });

      const updated = await storage.updateAiResponse(responseId, {
        responseText: aiResult.response,
        attemptsCount: currentAttempts + 1,
      });

      return res.json({
        ...updated,
        tokensUsed: aiResult.tokensUsed,
        creditsRemaining: user.credits,
      });
    } catch (error: any) {
      console.error('[/responses/:id/regenerate] error:', error);
      return res.status(500).json({ message: "Falha ao regenerar resposta" });
    }
  });

  app.get('/api/analytics/stats', requireAuth, async (req: any, res: any) => {
    try {
      const userId = req.user?.id;
      const stats = await storage.getUserStats(userId);
      res.json(stats);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch stats" });
    }
  });

  app.get('/api/credits/balance', requireAuth, async (req: any, res: any) => {
    try {
      const userId = req.user?.id;
      const balance = await storage.getUserCreditBalance(userId);
      res.json({ balance });
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch credit balance" });
    }
  });

  // Calendar productivity endpoints
  app.get('/api/leads', requireAuth, requireAdmin, async (req: any, res: any) => {
    try {
      const search = String(req.query.search || "").toLowerCase();
      const status = String(req.query.status || "");
      const all = await storage.getLeads(0, 500);
      let filtered = all;
      if (status) filtered = filtered.filter((l) => String(l.status).toLowerCase() === status.toLowerCase());
      if (search) {
        filtered = filtered.filter((l) =>
          String(l.companyName || "").toLowerCase().includes(search) ||
          String(l.contactName || "").toLowerCase().includes(search) ||
          String(l.email || "").toLowerCase().includes(search)
        );
      }
      res.json({ leads: filtered });
    } catch (error) {
      res.status(500).json({ message: "Erro ao carregar leads" });
    }
  });

  app.post('/api/leads', requireAuth, requireAdmin, async (req: any, res: any) => {
    try {
      const payload = req.body || {};
      if (!payload.companyName?.trim()) return res.status(400).json({ message: "companyName obrigatório" });
      const lead = await storage.createLead({
        companyName: payload.companyName,
        contactName: payload.contactName || '',
        email: payload.email || '',
        phone: payload.phone || '',
        website: payload.website || '',
        industry: payload.industry || '',
        region: payload.region || '',
        businessType: payload.businessType || '',
        source: payload.source || 'review_followup',
        status: payload.status || 'novo',
        emailStatus: payload.emailStatus || 'pending',
      } as any);
      res.json({ lead });
    } catch (error) {
      res.status(500).json({ message: "Erro ao criar lead" });
    }
  });

  app.patch('/api/leads/:id/status', requireAuth, requireAdmin, async (req: any, res: any) => {
    try {
      const id = Number(req.params.id);
      const nextStatus = String(req.body?.status || 'novo');
      const updated = await storage.updateLead(id, { status: nextStatus } as any);
      res.json({ lead: updated });
    } catch (error) {
      res.status(500).json({ message: "Erro ao atualizar estado do lead" });
    }
  });

  app.get('/api/leads/suggestions/from-reviews', requireAuth, requireFeature("hasClientManagement"), async (req: any, res: any) => {
    try {
      const userId = Number(req.user?.id);
      // Only the caller's own establishments (RJ-1.7): this used to read every customer's reviews.
      const ownEstablishments = await db.select({ id: establishments.id }).from(establishments)
        .where(eq(establishments.userId, userId));
      const establishmentIds = ownEstablishments.map((e) => e.id);
      if (establishmentIds.length === 0) return res.json({ suggestions: [] });
      const positiveReviews = await db.select().from(reviews).where(and(
        inArray(reviews.establishmentId, establishmentIds),
        eq(reviews.sentiment, 'positive'),
        gte(reviews.createdAt, new Date(Date.now() - 60 * 24 * 60 * 60 * 1000)),
      )).orderBy(desc(reviews.createdAt)).limit(100);

      const suggestions = positiveReviews
        .filter((r) => !!r.authorName && !!r.reviewText)
        .map((r) => {
          const hasBusinessSignal = /empresa|hotel|restaurante|equipa|ag[eê]ncia|clinic|store|business|team/i.test(r.reviewText || '');
          return {
            reviewId: r.id,
            contactName: r.authorName,
            companyName: `Lead de ${r.platform}`,
            reason: hasBusinessSignal
              ? "Review positiva com potencial comercial e sinal de negócio."
              : "Review positiva elegível para follow-up comercial.",
            suggestedStatus: 'novo',
          };
        })
        .slice(0, 20);

      res.json({ suggestions });
    } catch (error) {
      res.status(500).json({ message: "Erro ao gerar sugestões de follow-up" });
    }
  });

  app.post('/api/get-or-create-subscription', requireAuth, async (req: any, res: any) => {
    try {
      const userId = req.user?.id;
      let user = await storage.getUser(userId);

      if (!user) return res.status(404).json({ message: "User not found" });

      if ((user as any).stripeSubscriptionId) {
        const subscription = await stripe.subscriptions.retrieve((user as any).stripeSubscriptionId, {
          expand: ['latest_invoice.payment_intent']
        });
        const latestInvoice = subscription.latest_invoice as any;
        res.json({
          subscriptionId: subscription.id,
          clientSecret: latestInvoice?.payment_intent?.client_secret || null,
        });
        return;
      }

      const customer = await stripe.customers.create({
        email: user.email,
        name: `${user.firstName} ${user.lastName}`.trim(),
      });

      const subscription = await stripe.subscriptions.create({
        customer: customer.id,
        items: [{ price: process.env.STRIPE_PRICE_ID || "price_123" }],
        payment_behavior: 'default_incomplete',
        expand: ['latest_invoice.payment_intent'],
      });

      await storage.updateUserStripeInfo(userId, { customerId: customer.id, subscriptionId: subscription.id });
      
      const latestInvoice = subscription.latest_invoice as any;
      res.json({
        subscriptionId: subscription.id,
        clientSecret: latestInvoice?.payment_intent?.client_secret || null,
      });
    } catch (error: any) {
      console.error("Stripe error:", error);
      res.status(400).json({ error: { message: (error as Error).message } });
    }
  });

  app.post("/api/sentiment/analyze", requireAuth, trialRateLimit, generateRateLimit, async (req: any, res: any) => {
    try {
      const userId = req.user.id;
      const { text, platform } = req.body;
      
      const { aiResponseService } = await import("./services/ai-response-service.js");
      const analysis = await aiResponseService.analyzeSentiment(text);
      
      const sentimentData = {
        userId,
        platform,
        originalText: text,
        sentimentScore: analysis.sentimentScore?.toString() || "0",
        sentimentLabel: analysis.sentimentLabel || "neutral",
        emotions: analysis.emotions || {},
      };

      const savedAnalysis = await storage.createSentimentAnalysis(sentimentData);
      res.json(savedAnalysis);
    } catch (error) {
      res.status(500).json({ message: "Erro na análise de sentimento" });
    }
  });

  // Rotas finais: cada grupo registado à parte; uma falha já não esconde as seguintes (RJ-0.1).
  await registerRouteGroups([
    { name: "security-dashboard", register: () => registerSecurityDashboardRoutes(app) },
    { name: "system", register: () => registerSystemRoutes(app) },
    // Backoffice novo (operadores). As rotas antigas admin-management (criar utilizadores com
    // password, mudar papéis sem controlo) e admin/technical (descarregar o código-fonte)
    // foram removidas: contornavam a regra de um só super administrador.
    { name: "backoffice", register: async () => {
      const backofficeRoutes = (await import("./routes/backoffice.js")).default;
      app.use("/api/backoffice", backofficeRoutes);
    } },
    { name: "admin/social-media", register: async () => {
      const adminSocialMediaRoutes = (await import("./routes/admin-social-media.js")).default;
      app.use("/api/admin/social-media", requireAuth, requireAdmin, adminSocialMediaRoutes);
    } },
    { name: "admin/reports", register: async () => {
      const reportsRoutes = (await import("./routes/reports.js")).default;
      app.use("/api/admin/reports", requireAuth, requireAdmin, reportsRoutes);
    } },
    { name: "ai-training", register: async () => {
      const aiTrainingRoutes = (await import("./routes/ai-training.js")).default;
      app.use("/api/ai-training", aiTrainingRoutes);
    } },
    { name: "reviews", register: () => app.use("/api/reviews", reviewsRouter) },
    { name: "reviews-ai", register: () => app.use("/api/reviews-ai", reviewsAiRouter) },
    { name: "inbox", register: () => app.use("/api/inbox", inboxRouter) },
    { name: "quality-feedback", register: () => app.use("/api/quality-feedback", qualityFeedbackRouter) },
    { name: "errors", register: () => app.use("/api/errors", errorRoutes) },
    { name: "analytics", register: () => registerAnalyticsRoutes(app) },
    { name: "api-keys-guide", register: () => registerApiKeysGuideRoutes(app) },
    { name: "automation", register: () => registerAutomationRoutes(app) },
    { name: "billing", register: () => registerBillingRoutes(app) },
    { name: "content", register: () => registerContentRoutes(app) },
    { name: "corporate-social", register: () => registerCorporateSocialRoutes(app) },
    { name: "critical-systems", register: () => registerCriticalSystemsRoutes(app) },
  ], reportRouteFailure);
}

function reportRouteFailure(f: { name: string; message: string }) {
  console.error(`[routes] o grupo de rotas «${f.name}» não foi registado: ${f.message}`);
  recordAppError({ source: "server", kind: "exception", message: `Rotas «${f.name}» não registadas: ${f.message}`, path: "startup" }).catch(() => undefined);
}
