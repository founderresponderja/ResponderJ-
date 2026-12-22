import { Router } from "express";
import { PLANS, normalizePlan } from "../../shared/plans.js";
import crypto from "crypto";
import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { db } from "../db.js";
import { establishments, socialPlatformConnections } from "../../shared/schema.js";
import { encryptSensitiveData, decryptSensitiveData } from "../encryption.js";
import { FacebookReviewsService } from "../services/facebook-reviews-service.js";
import { FACEBOOK_SCOPES, facebookAppCredentials, facebookAvailableFor, parseSignedRequest } from "../services/facebook-logic.js";
import { connectLocation, locationsInUse } from "../services/google-locations.js";
import { locationId } from "../services/google-reviews-logic.js";
import { GoogleReviewsService } from "../services/google-reviews-service.js";
import { reviewSyncService } from "../services/review-sync-service.js";
import { storage } from "../storage.js";
import { requireAuth } from "../auth.js";

const router = Router();

const APP_BASE_URL = process.env.APP_BASE_URL || "http://localhost:3000";
const GOOGLE_CALLBACK_URL = "https://responderja.pt/api/platforms/callback/google";
const FACEBOOK_CALLBACK_URL = `${APP_BASE_URL}/api/platforms/callback/facebook`;
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
/** Endereço que abre a app (mobile/app.json, «scheme»). */
const APP_SCHEME = "responderja://";

// RJ-2.1: limites de plataformas vêm de shared/plans.ts.
const PLAN_PLATFORM_LIMITS: Record<string, number> = Object.fromEntries(
  Object.values(PLANS).map((p) => [p.key, p.maxPlatforms === -1 ? Number.POSITIVE_INFINITY : p.maxPlatforms]),
);

function normalizePlanId(planId: string | undefined) {
  return String(planId || "free").toLowerCase();
}

function getPlanLimit(planId: string | undefined) {
  return PLAN_PLATFORM_LIMITS[normalizePlan(planId)] ?? PLAN_PLATFORM_LIMITS.trial;
}

// Identity comes only from the verified Clerk token (set by requireAuth).
// Never trust a clerkUserId sent in the request body or query string.
function resolveExternalUserId(req: any) {
  return String(req.clerkUserId || "").trim();
}

// Plan comes from the authenticated user record, never from the client.
function resolveUserPlanId(req: any) {
  return normalizePlanId(req.user?.subscriptionPlan || req.user?.selectedPlan || "free");
}

async function countConnectedPlatforms(userId: number, establishmentId: number) {
  const rows = await db.select().from(socialPlatformConnections).where(and(
    eq(socialPlatformConnections.userId, userId),
    eq(socialPlatformConnections.establishmentId, establishmentId),
    // As que esperam pela escolha da página ou do local também ocupam o lugar: senão, ligava-se outra pelo meio.
    inArray(socialPlatformConnections.status, ["connected", "pending_page", "pending_location"]),
  ));
  return rows.length;
}

function resolveUserId(req: any): number | null {
  const id = Number(req.user?.id);
  return Number.isFinite(id) && id > 0 ? id : null;
}

// Every connection belongs to a real establishment of the authenticated user (RJ-1.1).
// - If the client names an establishment (agency mode), it must belong to this user.
// - Otherwise use the user's first establishment, creating one if needed.
// Returns null when the requested establishment is not the user's.
async function resolveEstablishmentId(req: any, userId: number): Promise<number | null> {
  const raw = req.body?.establishmentId ?? req.query?.establishmentId;
  const requested = raw !== undefined && raw !== null && raw !== "" ? Number(raw) : null;
  if (requested !== null && Number.isFinite(requested)) {
    const [owned] = await db.select({ id: establishments.id }).from(establishments).where(and(
      eq(establishments.id, requested),
      eq(establishments.userId, userId),
    ));
    return owned ? owned.id : null;
  }
  const establishment = await storage.ensureEstablishmentForUser(userId);
  return establishment.id;
}

async function exchangeGoogleCodeForTokens(code: string) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error("Google OAuth credentials are not configured.");
  }

  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: GOOGLE_CALLBACK_URL,
      grant_type: "authorization_code",
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Google token exchange failed (${response.status}): ${errorText}`);
  }

  return response.json() as Promise<{
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string;
    token_type?: string;
  }>;
}

function buildGoogleOAuthUrl(state: string) {
  const clientId = process.env.GOOGLE_CLIENT_ID || "";
  if (!clientId) {
    throw new Error("Google OAuth credentials are not configured.");
  }
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: GOOGLE_CALLBACK_URL,
    response_type: "code",
    access_type: "offline",
    include_granted_scopes: "true",
    scope: "https://www.googleapis.com/auth/business.manage",
    state,
    prompt: "consent",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

function buildFacebookOAuthUrl(state: string) {
  // RJ-4.7: permissões para ler as recomendações da página e responder como a página.
  return FacebookReviewsService.buildOAuthUrl(state, FACEBOOK_CALLBACK_URL, FACEBOOK_SCOPES);
}

/** Email de quem está a usar a app (o membro da equipa, se for o caso). */
function actorEmail(req: any): string {
  return String(req.member?.email || req.user?.email || "");
}

async function upsertConnection(input: {
  userId: number;
  clerkUserId: string;
  establishmentId: number;
  platform: string;
  accessToken?: string;
  refreshToken?: string;
  tokenExpiresAt?: Date | null;
  status?: string;
  meta?: Record<string, any>;
}): Promise<number> {
  const [existing] = await db.select().from(socialPlatformConnections).where(and(
    eq(socialPlatformConnections.userId, input.userId),
    eq(socialPlatformConnections.platform, input.platform),
    eq(socialPlatformConnections.establishmentId, input.establishmentId),
  ));

  const encryptedAccessToken = input.accessToken ? await encryptSensitiveData(input.accessToken) : null;
  const encryptedRefreshToken = input.refreshToken ? await encryptSensitiveData(input.refreshToken) : null;

  if (existing) {
    await db.update(socialPlatformConnections).set({
      status: input.status || "connected",
      accessToken: encryptedAccessToken ?? existing.accessToken,
      refreshToken: encryptedRefreshToken ?? existing.refreshToken,
      tokenExpiresAt: input.tokenExpiresAt ?? existing.tokenExpiresAt,
      meta: input.meta ?? existing.meta,
      updatedAt: new Date(),
    }).where(eq(socialPlatformConnections.id, existing.id));
    return existing.id;
  }

  const [created] = await db.insert(socialPlatformConnections).values({
    userId: input.userId,
    userExternalId: input.clerkUserId,
    establishmentId: input.establishmentId,
    platform: input.platform,
    status: input.status || "connected",
    accessToken: encryptedAccessToken,
    refreshToken: encryptedRefreshToken,
    tokenExpiresAt: input.tokenExpiresAt ?? null,
    meta: input.meta ?? {},
  }).returning({ id: socialPlatformConnections.id });
  return created.id;
}

router.get("/status", requireAuth, async (req, res) => {
  const userId = resolveUserId(req);
  if (!userId) return res.status(401).json({ error: "Inicie sessão para continuar." });
  const establishmentId = await resolveEstablishmentId(req, userId);
  if (establishmentId === null) return res.status(403).json({ error: "Negócio não encontrado." });

  await db.update(socialPlatformConnections).set({
    status: "disconnected",
    updatedAt: new Date(),
  }).where(and(
    eq(socialPlatformConnections.userId, userId),
    eq(socialPlatformConnections.establishmentId, establishmentId),
    ne(socialPlatformConnections.platform, "google"),
    ne(socialPlatformConnections.platform, "facebook"),
    eq(socialPlatformConnections.status, "connected"),
  ));

  const rows = await db.select().from(socialPlatformConnections)
    .where(and(
      eq(socialPlatformConnections.userId, userId),
      eq(socialPlatformConnections.establishmentId, establishmentId),
    ));

  // Local por escolher: os que já são de outros negócios da conta vêm marcados.
  const inUse = rows.some((r) => r.status === "pending_location") ? await locationsInUse({ userId, establishmentId }) : new Map<string, string>();

  const map: Record<string, any> = {};
  for (const row of rows) {
    if (row.platform !== "google" && row.platform !== "facebook") {
      continue;
    }
    // Prefer a connected row if duplicates exist for the same platform.
    if (map[row.platform]?.connected && row.status !== "connected") continue;
    const meta = (row.meta || {}) as any;
    map[row.platform] = {
      connected: row.status === "connected",
      status: row.status,
      lastSyncAt: row.lastSyncAt,
      // Página do Facebook ou local do Google ligado, ou a lista por escolher.
      ...(row.platform === "facebook" ? {
        pageName: meta.pageName || null,
        pages: row.status === "pending_page" ? (meta.pages || []) : undefined,
      } : {
        pageName: meta.location?.label || null,
        pages: row.status === "pending_location"
          ? (meta.locations || []).map((l: any) => ({ id: l.name, name: l.label, usedBy: inUse.get(locationId(l.name)) }))
          : undefined,
      }),
    };
  }

  res.json({
    google: map.google || { connected: false, status: "disconnected" },
    tripadvisor: map.tripadvisor || { connected: false, status: "disconnected" },
    booking: map.booking || { connected: false, status: "disconnected" },
    facebook: {
      ...(map.facebook || { connected: false, status: "disconnected" }),
      available: facebookAvailableFor(actorEmail(req), process.env),
    },
  });
});

router.post("/connect/:platform", requireAuth, async (req, res) => {
  const platform = String(req.params.platform || "").toLowerCase();
  const clerkUserId = resolveExternalUserId(req);
  const userId = resolveUserId(req);
  if (!clerkUserId || !userId) return res.status(401).json({ error: "Inicie sessão para continuar." });
  const establishmentId = await resolveEstablishmentId(req, userId);
  if (establishmentId === null) return res.status(403).json({ error: "Negócio não encontrado." });
  const planId = resolveUserPlanId(req);

  const [alreadyConnected] = await db.select().from(socialPlatformConnections).where(and(
    eq(socialPlatformConnections.userId, userId),
    eq(socialPlatformConnections.platform, platform),
    eq(socialPlatformConnections.establishmentId, establishmentId),
    ne(socialPlatformConnections.status, "disconnected"),
  ));
  if (!alreadyConnected) {
    const currentCount = await countConnectedPlatforms(userId, establishmentId);
    const planLimit = getPlanLimit(planId);
    if (currentCount >= planLimit) {
      return res.status(402).json({
        error: "Chegou ao limite de plataformas do seu plano.",
        code: "PLAN_PLATFORM_LIMIT_REACHED",
        planId,
        currentCount,
        allowed: Number.isFinite(planLimit) ? planLimit : "unlimited",
      });
    }
  }

  // RJ-4.5: só o Google tem ligação real (OAuth + sincronização de reviews). Antes TripAdvisor e
  // Booking ficavam "ligados" sem fazer nada (e gastavam o limite de plataformas do plano), e o
  // Facebook pedia autorização mas nunca importava reviews.
  const facebookOk = platform === "facebook" && facebookAvailableFor(actorEmail(req), process.env);
  if (platform !== "google" && !facebookOk) {
    return res.status(400).json({
      error: "A ligação direta a esta plataforma ainda não está disponível. Pode adicionar as avaliações à mão na Caixa de entrada.",
      code: "PLATFORM_NOT_AVAILABLE",
    });
  }

  if (platform === "google" || platform === "facebook") {
    const state = crypto.randomBytes(16).toString("hex");
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    storage.cleanupExpiredOAuthStates().catch((e) => {
      console.warn("[oauth] cleanupExpiredOAuthStates failed:", e);
    });

    await storage.createOAuthState({
      state,
      userExternalId: clerkUserId,
      userId,
      platform,
      establishmentId,
      // Começada na app: o regresso volta à app, que conclui a ligação com a sessão dela.
      meta: req.body?.client === "app" ? { client: "app" } : {},
      expiresAt,
    });

    const oauthUrl = platform === "google" ? buildGoogleOAuthUrl(state) : buildFacebookOAuthUrl(state);
    return res.json({ oauthUrl });
  }

  return res.status(400).json({ error: "Plataforma não suportada." });
});

/**
 * Regresso do Google ou do Facebook. Aqui não se liga nada: este pedido não traz sessão. O código fica guardado,
 * cifrado, até a pessoa que começou o pedir com a sessão dela (POST /finish) e o bilhete, que só segue para o
 * navegador que voltou da autorização.
 */
const FINISH_MINUTES = 10;
const ticketKey = (ticket: string) => `bilhete:${crypto.createHash("sha256").update(ticket).digest("hex")}`;

router.get("/callback/:platform", async (req, res) => {
  const platform = String(req.params.platform || "").toLowerCase();
  const state = String(req.query.state || "");
  const code = String(req.query.code || "");
  const error = String(req.query.error || "");

  // Os estados são sempre 32 algarismos hexadecimais: um bilhete nunca serve de estado.
  const stateEntry = /^[0-9a-f]{32}$/.test(state) ? await storage.getOAuthState(state) : undefined;
  const fromApp = (stateEntry?.meta as any)?.client === "app";
  const back = (params: string) => res.redirect(fromApp
    ? `${APP_SCHEME}platforms?platformConnect=${platform}&${params}`
    : `${APP_BASE_URL}/?platformConnect=${platform}&${params}`);

  if (error) return back("status=error");
  if (stateEntry) await storage.deleteOAuthState(state).catch(() => {});
  if (
    !stateEntry ||
    stateEntry.platform !== platform ||
    stateEntry.expiresAt < new Date() ||
    !code ||
    !stateEntry.userId ||
    !stateEntry.establishmentId
  ) return back("status=invalid_state");

  const ticket = crypto.randomBytes(32).toString("hex");
  await storage.createOAuthState({
    state: ticketKey(ticket),
    userExternalId: stateEntry.userExternalId,
    userId: stateEntry.userId,
    platform,
    establishmentId: stateEntry.establishmentId,
    meta: { code: await encryptSensitiveData(code) },
    expiresAt: new Date(Date.now() + FINISH_MINUTES * 60 * 1000),
  });
  return back(`status=finish&ticket=${ticket}`);
});

/** Conclui a ligação: a sessão tem de ser a da conta que a começou. Devolve o mesmo estado que antes vinha no endereço. */
router.post("/finish", requireAuth, async (req, res) => {
  const userId = resolveUserId(req);
  if (!userId) return res.status(401).json({ error: "Inicie sessão para continuar." });
  const ticket = String(req.body?.ticket || "");
  const entry = /^[0-9a-f]{64}$/.test(ticket) ? await storage.getOAuthState(ticketKey(ticket)) : undefined;
  if (entry) await storage.deleteOAuthState(entry.state); // serve uma só vez
  if (!entry || entry.expiresAt < new Date() || !entry.establishmentId) {
    return res.status(400).json({ error: "A autorização expirou. Volte a ligar a plataforma.", code: "invalid_state" });
  }
  if (Number(entry.userId) !== userId) {
    console.warn(`[oauth] ligação começada na conta ${entry.userId} e terminada na ${userId}: recusada.`);
    return res.status(403).json({ error: "Esta ligação foi começada noutra conta do Responder Já. Não se ligou nada.", code: "other_account" });
  }
  const code = await decryptSensitiveData(String((entry.meta as any)?.code || ""));
  const status = await finishConnection({
    platform: entry.platform, code, userId, clerkUserId: entry.userExternalId, establishmentId: entry.establishmentId,
  });
  return res.json({ platform: entry.platform, status, establishmentId: entry.establishmentId });
});

type ConnectionResult = "connected" | "choose_page" | "no_pages" | "choose_location" | "no_locations" | "location_in_use" | "token_exchange_failed";

async function finishConnection(input: { platform: string; code: string; userId: number; clerkUserId: string; establishmentId: number }): Promise<ConnectionResult> {
  const { platform, code, ...owner } = input;
  const oauthConnectedAt = new Date().toISOString();
  try {
    if (platform === "google") {
      const tokenData = await exchangeGoogleCodeForTokens(code);
      if (!tokenData.access_token) return "token_exchange_failed";
      const { locations, partial } = await GoogleReviewsService.listLocations(tokenData.access_token);
      if (locations.length === 0) return "no_locations";
      const inUse = await locationsInUse(owner);
      if (locations.every((l) => inUse.has(locationId(l.name)))) return "location_in_use";
      // Renovar a autorização mantém o local que este negócio já tinha; desligar esquece-o.
      const [before] = await db.select({ meta: socialPlatformConnections.meta }).from(socialPlatformConnections).where(and(
        eq(socialPlatformConnections.userId, owner.userId),
        eq(socialPlatformConnections.platform, platform),
        eq(socialPlatformConnections.establishmentId, owner.establishmentId),
      ));
      const current = locationId((before?.meta as any)?.location?.name);
      // Com um só local fica logo esse, a não ser que a lista tenha vindo incompleta: aí escolhe a pessoa.
      const location = locations.length === 1 && !partial ? locations[0] : locations.find((l) => locationId(l.name) === current);
      const connectionId = await upsertConnection({
        ...owner, platform, accessToken: tokenData.access_token, refreshToken: tokenData.refresh_token || "", status: "pending_location",
        tokenExpiresAt: new Date(Date.now() + (tokenData.expires_in || 3600) * 1000),
        meta: { oauthConnectedAt, mode: "oauth_api", scope: tokenData.scope || "", tokenType: tokenData.token_type || "Bearer", locations },
      });
      return location && (await connectLocation(connectionId, owner, location)).connected ? "connected" : "choose_location";
    }
    // RJ-4.7 (Facebook): código -> token de utilizador longo -> páginas que a pessoa gere.
    const { userToken, expiresAt } = await FacebookReviewsService.exchangeCode(code, FACEBOOK_CALLBACK_URL);
    const me = await FacebookReviewsService.me(userToken);
    const pages = await FacebookReviewsService.listPages(userToken);
    if (pages.length === 0) return "no_pages";
    const base = { oauthConnectedAt, mode: "oauth_api", facebookUserId: me.id, graphVersion: FacebookReviewsService.graphVersion };
    if (pages.length === 1) {
      await upsertConnection({
        ...owner, platform, accessToken: pages[0].access_token, tokenExpiresAt: null, status: "connected",
        meta: { ...base, pageId: pages[0].id, pageName: pages[0].name },
      });
      return "connected";
    }
    // Várias páginas: guarda o token de utilizador (cifrado) e pede à pessoa que escolha.
    await upsertConnection({
      ...owner, platform, accessToken: userToken, tokenExpiresAt: expiresAt, status: "pending_page",
      meta: { ...base, pages: pages.map((p) => ({ id: p.id, name: p.name })) },
    });
    return "choose_page";
  } catch (error: any) {
    console.error(`[oauth] ${platform}: a troca do código falhou:`, error?.message);
    return "token_exchange_failed";
  }
}

// RJ-4.7: escolher a página do Facebook quando a pessoa gere mais do que uma.
router.post("/facebook/select-page", requireAuth, async (req, res) => {
  const userId = resolveUserId(req);
  if (!userId) return res.status(401).json({ error: "Inicie sessão para continuar." });
  const establishmentId = await resolveEstablishmentId(req, userId);
  if (establishmentId === null) return res.status(403).json({ error: "Negócio não encontrado." });
  const pageId = String(req.body?.pageId || "");
  if (!pageId) return res.status(400).json({ error: "Página em falta." });

  const [conn] = await db.select().from(socialPlatformConnections).where(and(
    eq(socialPlatformConnections.userId, userId),
    eq(socialPlatformConnections.establishmentId, establishmentId),
    eq(socialPlatformConnections.platform, "facebook"),
    eq(socialPlatformConnections.status, "pending_page"),
  ));
  if (!conn?.accessToken) return res.status(404).json({ error: "Não há nenhuma ligação do Facebook à espera de página." });

  try {
    const userToken = await decryptSensitiveData(conn.accessToken);
    const page = (await FacebookReviewsService.listPages(userToken)).find((p) => p.id === pageId);
    if (!page) return res.status(404).json({ error: "Essa página já não está disponível nesta conta do Facebook." });
    const meta = { ...((conn.meta || {}) as any), pageId: page.id, pageName: page.name };
    delete (meta as any).pages;
    await db.update(socialPlatformConnections).set({
      accessToken: await encryptSensitiveData(page.access_token),
      tokenExpiresAt: null,
      status: "connected",
      meta,
      updatedAt: new Date(),
    }).where(eq(socialPlatformConnections.id, conn.id));
    return res.json({ connected: true, pageName: page.name });
  } catch (error: any) {
    console.error("[facebook] select-page failed:", error?.message);
    return res.status(502).json({ error: "Não foi possível ligar a página. Volte a ligar o Facebook." });
  }
});

// Escolher o local do negócio quando a conta Google tem vários.
router.post("/google/select-location", requireAuth, async (req, res) => {
  const userId = resolveUserId(req);
  if (!userId) return res.status(401).json({ error: "Inicie sessão para continuar." });
  const establishmentId = await resolveEstablishmentId(req, userId);
  if (establishmentId === null) return res.status(403).json({ error: "Negócio não encontrado." });
  const id = locationId(String(req.body?.locationId || ""));
  if (!id) return res.status(400).json({ error: "Local em falta." });

  const [conn] = await db.select().from(socialPlatformConnections).where(and(
    eq(socialPlatformConnections.userId, userId),
    eq(socialPlatformConnections.establishmentId, establishmentId),
    eq(socialPlatformConnections.platform, "google"),
    eq(socialPlatformConnections.status, "pending_location"),
  ));
  if (!conn) return res.status(404).json({ error: "Não há nenhuma ligação do Google à espera de local." });
  const location = ((conn.meta as any)?.locations || []).find((l: any) => locationId(l.name) === id);
  if (!location) return res.status(404).json({ error: "Esse local não está nesta conta do Google. Volte a ligar o Google." });
  const result = await connectLocation(conn.id, { userId, establishmentId }, location);
  if (result.usedBy) return res.status(409).json({ error: `Esse local já está ligado a ${result.usedBy}.`, code: "location_in_use" });
  if (result.gone) return res.status(404).json({ error: "Não há nenhuma ligação do Google à espera de local." });
  return res.json({ connected: true, pageName: location.label });
});

// RJ-4.7: pedido de apagamento de dados da Meta (obrigatório para a aprovação da app).
// A Meta envia signed_request quando alguém remove a app nas definições do Facebook.
router.post("/facebook/data-deletion", async (req, res) => {
  const { appSecret } = facebookAppCredentials(process.env);
  const data = parseSignedRequest(String(req.body?.signed_request || ""), appSecret);
  if (!data?.user_id) return res.status(400).json({ error: "Pedido inválido." });
  const code = crypto.randomBytes(8).toString("hex");
  await db.update(socialPlatformConnections).set({
    status: "disconnected",
    accessToken: null,
    refreshToken: null,
    meta: sql`coalesce(${socialPlatformConnections.meta}, '{}'::jsonb) || ${JSON.stringify({ dataDeletion: { code, at: new Date().toISOString() } })}::jsonb`,
    updatedAt: new Date(),
  }).where(and(
    eq(socialPlatformConnections.platform, "facebook"),
    sql`${socialPlatformConnections.meta}->>'facebookUserId' = ${String(data.user_id)}`,
  ));
  return res.json({ url: `${APP_BASE_URL}/api/platforms/facebook/data-deletion?code=${code}`, confirmation_code: code });
});

router.get("/facebook/data-deletion", async (req, res) => {
  const code = String(req.query.code || "").replace(/[^a-f0-9]/g, "").slice(0, 32);
  res.type("text/plain").send(code
    ? `Pedido ${code}: a ligação ao Facebook foi desligada e os tokens de acesso foram apagados.`
    : "Indique o código do pedido.");
});

router.get("/sync/google", requireAuth, async (req, res) => {
  const userId = resolveUserId(req);
  if (!userId) return res.status(401).json({ error: "Inicie sessão para continuar." });
  const establishmentId = await resolveEstablishmentId(req, userId);
  if (establishmentId === null) return res.status(403).json({ error: "Negócio não encontrado." });

  const rows = await db.select().from(socialPlatformConnections).where(and(
    eq(socialPlatformConnections.userId, userId),
    eq(socialPlatformConnections.platform, "google"),
    inArray(socialPlatformConnections.status, ["connected", "pending_location"]),
    eq(socialPlatformConnections.establishmentId, establishmentId),
  ));

  if (rows.length === 0) {
    return res.status(404).json({ error: "Nenhuma ligação Google ativa encontrada." });
  }

  const { imported, failed, waiting } = await reviewSyncService.syncGoogle(rows);
  if (waiting === rows.length) return res.status(409).json({ error: "Esta conta do Google tem vários locais. Escolha o deste negócio em Plataformas.", code: "choose_location" });
  // Antes dizia «concluída» mesmo quando o Google recusava.
  if (failed === rows.length) return res.status(502).json({ error: "Não foi possível sincronizar com o Google. Tente outra vez ou volte a ligar o Google." });
  return res.json({ ok: true, syncedConnections: rows.length, imported, syncedAt: new Date().toISOString() });
});

router.post("/disconnect/:platform", requireAuth, async (req, res) => {
  const platform = String(req.params.platform || "").toLowerCase();
  const userId = resolveUserId(req);
  if (!userId) return res.status(401).json({ error: "Inicie sessão para continuar." });
  const establishmentId = await resolveEstablishmentId(req, userId);
  if (establishmentId === null) return res.status(403).json({ error: "Negócio não encontrado." });

  // Disconnect every active row for this platform (there may be legacy duplicates).
  // Desligar apaga as chaves de acesso: sem elas, o Responder Já deixa mesmo de conseguir entrar.
  await db.update(socialPlatformConnections).set({
    status: "disconnected",
    accessToken: null,
    refreshToken: null,
    tokenExpiresAt: null,
    // O local do Google também: é assim que se muda de local (desligar e voltar a ligar).
    meta: sql`coalesce(${socialPlatformConnections.meta}, '{}'::jsonb) - 'location' - 'locations'`,
    updatedAt: new Date(),
  }).where(and(
    eq(socialPlatformConnections.userId, userId),
    eq(socialPlatformConnections.platform, platform),
    eq(socialPlatformConnections.establishmentId, establishmentId),
  ));

  return res.json({ disconnected: true });
});

router.post("/sync-now", async (req, res) => {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    return res.status(503).json({ error: "Sync not configured." });
  }
  // RJ-3.5: o segredo vem no cabeçalho Authorization (como no agendamento), nunca no corpo,
  // e é comparado em tempo constante.
  const authHeader = String(req.headers.authorization || "");
  const providedSecret = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  const a = Buffer.from(providedSecret);
  const b = Buffer.from(cronSecret);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(401).json({ error: "Unauthorized." });
  }

  await reviewSyncService.syncAllConnectedPlatforms();
  return res.json({ ok: true, syncedAt: new Date().toISOString() });
});

export default router;
