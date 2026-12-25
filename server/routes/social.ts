// Módulo Social dentro do Responder Já (vindo da app Amplia-Social). Tudo com a sessão normal.
//   GET  /api/social/usage      -> gerações usadas e limite do mês
//   POST /api/social/generate   -> textos para as 5 redes a partir de uma ideia (1 geração)
//   POST /api/social/translate  -> traduz um texto (não conta)
//   POST /api/social/image      -> imagem para um post (1 geração); devolve um endereço assinado e o texto alternativo
//   GET  /api/social/images/:id -> a imagem guardada (endereço assinado; o <img> não envia a sessão)
//   GET  /api/social/images     -> biblioteca: as imagens do utilizador (12 meses), com o texto alternativo
//   GET  /api/social/history    -> últimos rascunhos gerados
//   POST /api/social/media/upload-url -> Social PR 1: sessão para o browser enviar uma foto/vídeo ao Google Cloud
//   GET  /api/social/media/url        -> endereço temporário para ler um ficheiro enviado (15 min)
//   POST /api/social/from-review -> RJ-16.1: avaliação de 4-5 estrelas -> textos para as redes escolhidas (1 geração)
//   POST /api/social/carousel   -> carrossel do Instagram: plano das imagens (1 geração; Profissional e Agência)
//   POST /api/social/carousel/:id/slides/:index/image -> uma imagem do carrossel (sem gastar gerações; até 3 vezes cada)
//   GET  /api/social/carousel/:id -> carrossel guardado (para reabrir a partir do histórico)
//   POST /api/social/trends     -> ideias em tendência (pesquisa Google; não gasta gerações; 3 no plano gratuito)
//   POST /api/social/video      -> vídeo com IA (Veo, ~15 s; 5 gerações; Profissional e Agência; precisa do bucket)
//   GET  /api/social/video?draftsId=&network= -> vídeo mais recente deste rascunho e rede (o painel retoma-o)
//   GET  /api/social/video/:id  -> estado do vídeo (o ecrã pergunta de 10 em 10 s; avança as partes no Google)
//   GET  /api/social/videos     -> vídeos prontos (para «Imagens»)
// A chave da IA fica no servidor (Agent Platform, pós-pago); o browser nunca a envia.

import { Router } from "express";
import { and, asc, count, desc, eq, gte, isNull, lt, ne, sql } from "drizzle-orm";
import { GoogleGenAI } from "@google/genai";
import { db, pool } from "../db.js";
import { establishments, reviews, socialGenerations, socialProfiles, socialScheduledPosts } from "../../shared/schema.js";
import { SCHEDULE_LIMITS, validateSchedule } from "../../shared/social-schedule.js";
import { requestLang } from "../i18n/messages.js";
import { canTurnIntoPost, customerDisplayName } from "../../shared/review-post.js";
import { buildReviewPostPrompt, parseReviewPostResponse, reviewPostResponseSchema, validateFromReviewInput } from "../services/review-post-logic.js";
import { saveProfilePatch } from "../services/social-profile-store.js";
import { requireAuth } from "../auth.js";
import { SOCIAL_AI_PATHS, requireSocialPlan } from "../services/social-plan.js";
import { withAiBudget } from "../services/ai-budget.js";
import { spendDaily } from "../services/daily-limits.js";
import { PLANS, normalizePlan } from "../../shared/plans.js";
import { generateRateLimit } from "../middleware/security.js";
import { genAIConfig, mainModel, requireGenAI, thinkingConfigFor } from "../services/genai-client.js";
import {
  DEFAULT_IMAGE_MODEL, DRAFTS_SYSTEM_INSTRUCTION, buildDraftsPrompt, buildImagePrompt, buildTranslatePrompt,
  BURST_PER_MINUTE, SOCIAL_LANGUAGES, checkSocialQuota, draftsResponseSchema, monthStartUtc, parseDraftsResponse, parseMediaDescription, socialMonthlyLimit,
  validateGenerateInput, validateImageInput, validateTranslateInput,
  validateProfilePatch, mergeProfiles, profileFromBusiness, withBusinessDefaults, PROFILE_FIELDS, type SocialProfileFields,
} from "../services/social-logic.js";
import { randomUUID } from "node:crypto";
import { MEDIA_LIMITS, isOwnedObject, objectNameFor, validateMediaFile } from "../../shared/social-media.js";
import { allowedOrigins, createUploadSession, gsUri, isMediaStoreConfigured, objectMeta, readUrlFor } from "../services/social-media-store.js";
import {
  IMAGE_LINK_TTL_S, MEDIA_AI_BUDGET_MS, NO_IMAGE, refusedImage, networkLabel, altTextFromParts, buildImagePromptWithAlt, decodeImagePart, generationLogLine,
  signImageLink, usageFromResponse, verifyImageLink, isAiBusy, withAiRetry, type AiUsage,
} from "../services/social-media-logic.js";
import {
  CAROUSEL_LIMITS, GIVE_BACK_ATTEMPT_SQL, GIVE_BACK_CALL_SQL, RESERVE_IMAGE_SQL, SET_IMAGE_SQL, carouselCallCap, carouselCallsLeft, buildCarouselImagePrompt, buildCarouselPlanPrompt, carouselAllowed, carouselPlanSchema, parseCarouselPlan,
  validateCarouselInput, type CarouselPlan,
} from "../services/social-carousel-logic.js";
import { GenerateVideosOperation } from "@google/genai";
import {
  ADVANCE_VIDEO_SQL, MONTH_USAGE_SQL, videoConfigured, videoFailDetail, VIDEO_FAIL_MESSAGES, VIDEO_NEGATIVE_PROMPT, buildExtendPrompt, buildVideoPrompt,
  nextVideoAction, validateVideoInput, videoFolder, videoObjectFromUri, viewOperation,
} from "../services/social-video-logic.js";
import { VIDEO_LIMITS, videoMonthlyCap, videoProgress, videoQuota, type VideoStatus } from "../../shared/social-video.js";
import { mediaBucket } from "../services/social-media-store.js";
import { profileHashtags } from "../services/social-seo.js";
import { buildTrendsPrompt, groundingFrom, parseTrends, validateTrendsInput } from "../services/social-trends-logic.js";
import { TRENDS_LIMITS, trendsQuota } from "../../shared/social-trends.js";

const router = Router();

const imageSecret = () => process.env.SOCIAL_IMAGE_SECRET || process.env.ENCRYPTION_KEY || process.env.CLERK_SECRET_KEY || "dev-social-images";

// Antes do requireAuth: o <img> do ecrã não envia a sessão; a assinatura no endereço faz de chave.
router.get("/images/:id", async (req: any, res) => {
  const v = verifyImageLink({ id: req.params.id, u: req.query.u, e: req.query.e, s: req.query.s }, imageSecret());
  if (v.ok === false) return res.status(404).end();
  const ok = v as { id: number; userId: number };
  const { rows } = await pool.query("SELECT mime, data FROM social_images WHERE id = $1 AND user_id = $2", [ok.id, ok.userId]);
  if (!rows.length) return res.status(404).end();
  res.setHeader("Content-Type", rows[0].mime);
  res.setHeader("Cache-Control", "private, max-age=604800, immutable");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.send(Buffer.from(rows[0].data));
});

router.use(requireAuth, generateRateLimit);
// RJ-13.7: o Gratuito não tem redes sociais (402 antes de qualquer IA ou pesquisa paga, /translate e /trends incluídos).
router.post(SOCIAL_AI_PATHS, requireSocialPlan);

/** Corta uma chamada à IA ao fim de `ms` (o limite vem do orçamento de withAiRetry, abaixo dos 60 s da Vercel). */
const withTimeout = <T,>(p: Promise<T>, ms: number): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([p, new Promise<T>((_, reject) => { timer = setTimeout(() => reject(new Error("timeout")), Math.max(1000, ms)); })])
    .finally(() => clearTimeout(timer)) as Promise<T>;
};

const logGeneration = (e: Parameters<typeof generationLogLine>[0]) => console.log(generationLogLine(e));
const NO_USAGE: AiUsage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };

// ---- Perfil ----------------------------------------------------------------------------------

/**
 * SEO local (hashtags e SEO, 08/12/2026): palavras-chave e tipo do negócio pedido, ou do primeiro da conta.
 * O perfil base da Agência não tem negócio (como em businessLayer): não leva as palavras de um cliente.
 */
async function seoContext(user: any, establishmentId: number | null) {
  if (establishmentId === null && isAgencyUser(user)) return null;
  const rows = await db.select({ id: establishments.id, keywords: establishments.keywords, type: establishments.type })
    .from(establishments).where(eq(establishments.userId, user.id)).orderBy(establishments.id);
  const est = establishmentId === null ? rows[0] : rows.find((e) => e.id === establishmentId);
  return est ? { keywords: est.keywords || [], businessType: est.type || "" } : null;
}

async function ownedEstablishments(userId: number) {
  return db.select({ id: establishments.id, name: establishments.name, logoUrl: establishments.logoUrl, brandTone: establishments.brandTone })
    .from(establishments).where(eq(establishments.userId, userId)).orderBy(establishments.id);
}

const isAgencyUser = (user: any) => PLANS[normalizePlan(user?.subscriptionPlan || user?.selectedPlan)].features.hasClientManagement;

/**
 * Camada do «Perfil do negócio»: o negócio pedido; numa conta sem Agência, o perfil da conta usa o
 * (primeiro) negócio da conta; o perfil base da Agência não tem camada de negócio.
 */
async function businessLayer(user: any, establishmentId: number | null) {
  if (establishmentId === null && isAgencyUser(user)) return {};
  const owned = await ownedEstablishments(user.id);
  const est = establishmentId === null ? owned[0] : owned.find((e) => e.id === establishmentId);
  return profileFromBusiness(est);
}

/** Negócio pedido, se for da conta; null = perfil base; undefined = não é da conta. */
async function resolveEstablishment(userId: number, raw: unknown): Promise<number | null | undefined> {
  if (raw === undefined || raw === null || raw === "" || raw === "null") return null;
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) return undefined;
  const owned = await ownedEstablishments(userId);
  return owned.some((e) => e.id === id) ? id : undefined;
}

async function loadFields(userId: number, establishmentId: number | null): Promise<SocialProfileFields | null> {
  const [row] = await db.select({ fields: socialProfiles.fields }).from(socialProfiles).where(and(
    eq(socialProfiles.userId, userId),
    establishmentId === null ? isNull(socialProfiles.establishmentId) : eq(socialProfiles.establishmentId, establishmentId),
  ));
  return row ? ((row.fields || {}) as SocialProfileFields) : null;
}

async function effectiveProfile(user: any, establishmentId: number | null): Promise<SocialProfileFields> {
  const base = (await loadFields(user.id, null)) || {};
  const merged = mergeProfiles(base, establishmentId === null ? null : await loadFields(user.id, establishmentId));
  return withBusinessDefaults(merged, await businessLayer(user, establishmentId)).effective;
}

/** Texto SQL com $1, $2… e os seus valores, para correr dentro de uma transação do Drizzle. */
const withParams = (text: string, params: unknown[]) =>
  sql.join(text.split(/(\$\d+)/).map((p) => (/^\$\d+$/.test(p) ? sql`${params[Number(p.slice(1)) - 1]}` : sql.raw(p))));

type On = Pick<typeof db, "execute" | "select">;

/** `on`: dentro de uma transação, para contar e reservar sem outro pedido pelo meio. */
async function usage(userId: number, on: On = db) {
  const since = monthStartUtc();
  const minuteAgo = new Date(Date.now() - 60_000);
  // Pesado: um vídeo conta 5 gerações (MONTH_USAGE_SQL).
  const { rows: [month] } = await on.execute(withParams(MONTH_USAGE_SQL, [userId, since.toISOString()])) as any;
  const [minute] = await on.select({ n: count() }).from(socialGenerations)
    .where(and(eq(socialGenerations.userId, userId), gte(socialGenerations.createdAt, minuteAgo), ne(socialGenerations.kind, "trends")));
  return { usedThisMonth: Number(month?.used || 0), videosThisMonth: Number(month?.videos || 0), usedLastMinute: Number(minute?.n || 0), periodStart: since };
}

type NewGeneration = Omit<typeof socialGenerations.$inferInsert, "id" | "userId" | "createdAt">;

/**
 * Conta e reserva a vaga antes de chamar a IA. Os pedidos da mesma conta esperam uns pelos outros (só nesta conta e só
 * durante a contagem): pedidos ao mesmo tempo não passam o limite, e a última vaga não é recusada a todos.
 * Devolve o motivo da recusa ou o id da linha reservada.
 */
async function reserve<R, C = Awaited<ReturnType<typeof usage>>>(
  userId: number, values: NewGeneration, refuse: (u: C) => R | null,
  counts: (userId: number, on: On) => Promise<C> = usage as any, // as tendências têm contadores próprios
): Promise<{ refused: R } | { id: number }> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('social_generations'), ${userId}::int)`);
    const refused = refuse(await counts(userId, tx as any));
    if (refused !== null) return { refused };
    const [row] = await tx.insert(socialGenerations).values({ ...values, userId }).returning({ id: socialGenerations.id });
    return row;
  });
}

/** Tira a reserva: a IA falhou e a geração não se gasta. Se não der para tirar, deixa de contar em 10 minutos. */
const release = (userId: number, id: number) => db.delete(socialGenerations)
  .where(and(eq(socialGenerations.id, id), eq(socialGenerations.userId, userId)))
  .catch((e: any) => console.error("[social] retirar a reserva falhou:", e?.message || e));

/** Troca a reserva pela geração feita. */
async function saveGeneration(userId: number, id: number, values: NewGeneration) {
  const [row] = await db.update(socialGenerations).set(values)
    .where(and(eq(socialGenerations.id, id), eq(socialGenerations.userId, userId)))
    .returning({ id: socialGenerations.id, createdAt: socialGenerations.createdAt });
  if (!row) throw new Error("a reserva da geração desapareceu");
  return row;
}

/** Reserva 1 geração, ou responde 429 e devolve null. */
async function guard(req: any, res: any): Promise<number | null> {
  const limit = socialMonthlyLimit(req.user);
  const slot = await reserve(req.user.id, { kind: "reserved" }, (u) => {
    const check = checkSocialQuota({ limit, usedThisMonth: u.usedThisMonth, usedLastMinute: u.usedLastMinute });
    return check.allowed ? null : check.reason;
  });
  if ("id" in slot) return slot.id;
  res.status(429).json(slot.refused === "burst"
    ? { message: "Demasiados pedidos seguidos. Aguarde um minuto.", code: "social_burst" }
    : { message: "Chegou ao limite de gerações do seu plano este mês.", code: "social_monthly_limit", limit });
  return null;
}

const aiError = (res: any, where: string, error: any, extra: Record<string, unknown> = {}) => {
  const timeout = error?.message === "timeout", busy = isAiBusy(error);
  console.error(`[social] ${where} falhou:`, error?.message || error);
  return res.status(timeout ? 504 : busy ? 503 : 502).json({
    message: busy ? "A IA está com demasiados pedidos neste momento. Espere um minuto e tente outra vez." : timeout ? "A IA demorou demasiado. Tente outra vez." : "Não foi possível gerar agora. Tente outra vez.",
    code: timeout ? "ai_timeout" : busy ? "ai_busy" : "ai_error",
    attempts: Number(error?.aiAttempts) || 1,
    ...extra,
  });
};

router.get("/usage", async (req: any, res) => {
  const limit = socialMonthlyLimit(req.user);
  const u = await usage(req.user.id);
  res.json({
    used: u.usedThisMonth,
    limit,
    remaining: limit === -1 ? -1 : Math.max(0, limit - u.usedThisMonth),
    periodStart: u.periodStart.toISOString(),
    // Social PR 1: a zona de fotos e vídeos só aparece com o armazenamento configurado.
    mediaEnabled: isMediaStoreConfigured(),
    // Carrossel do Instagram: só nos planos Profissional e Agência.
    carousel: carouselAllowed(req.user),
    // Ideias em tendência: não gastam gerações; 3 no plano gratuito (-1 = sem limite mensal).
    trends: await trendsUsage(req.user),
    // Vídeo com IA (Veo): Profissional e Agência; só aparece com o bucket ligado.
    video: videoUsage(req.user, u.videosThisMonth),
  });
});

// ---- Fotos e vídeos (Social PR 1) -------------------------------------------------------------

const mediaUnavailable = (res: any) => res.status(503).json({
  message: "O envio de fotos e vídeos ainda não está disponível. Pode gerar textos só com a ideia.",
  code: "media_not_configured",
});

router.post("/media/upload-url", async (req: any, res) => {
  if (!isMediaStoreConfigured()) return mediaUnavailable(res);
  const check = validateMediaFile({
    name: String(req.body?.name || ""), type: String(req.body?.type || ""), size: Number(req.body?.size),
    durationSec: req.body?.durationSec === undefined ? undefined : Number(req.body.durationSec),
  });
  if (check.ok === false) return res.status(400).json({ message: check.error, code: "media_invalid" });
  // A app do telemóvel não envia Origin (um browser envia-o sempre num POST): a sessão da conta já foi confirmada em cima.
  const origin = String(req.get("origin") || allowedOrigins()[0]);
  if (!allowedOrigins().includes(origin)) return res.status(403).json({ message: "Envio só a partir da app.", code: "media_origin" });
  const megabytes = Math.ceil(Number(req.body.size) / (1024 * 1024));
  const room = await spendDaily([{ key: `ficheiros-mb:${req.user.id}`, max: isAgencyUser(req.user) ? 10_000 : 3_000, amount: megabytes }]);
  if (!room.ok) return res.status(429).json({ message: "Chegou ao limite diário de envio de fotos e vídeos. Volte a tentar amanhã.", code: "media_daily_limit" });
  try {
    const objectName = objectNameFor(req.user.id, randomUUID(), check.value.type);
    const uploadUrl = await createUploadSession({ objectName, contentType: check.value.type, size: Number(req.body.size), origin });
    res.json({ uploadUrl, objectName, type: check.value.type });
  } catch (error: any) {
    console.error("[social] upload-url falhou:", error?.message || error);
    res.status(502).json({ message: "Não foi possível preparar o envio. Tente outra vez.", code: "media_upload_failed" });
  }
});

router.get("/media/url", async (req: any, res) => {
  if (!isMediaStoreConfigured()) return mediaUnavailable(res);
  const objectName = String(req.query.objectName || "");
  if (!isOwnedObject(req.user.id, objectName)) return res.status(404).json({ message: "Ficheiro não encontrado." });
  res.json({ url: readUrlFor(objectName), expiresInSeconds: 900 });
});

/** Confirma que cada ficheiro é desta conta, que o envio terminou e que respeita os limites. */
async function checkUploadedMedia(userId: number, media: { objectName: string; type: string }[]): Promise<string | null> {
  if (media.length === 0) return null;
  if (!isMediaStoreConfigured()) return "O envio de fotos e vídeos ainda não está disponível.";
  for (const m of media) {
    if (!isOwnedObject(userId, m.objectName)) return "Ficheiro não encontrado.";
    const meta = await objectMeta(m.objectName);
    if (!meta) return "Um ficheiro ainda não acabou de ser enviado. Espere pelo fim do envio.";
    const max = m.type.startsWith("video/") ? MEDIA_LIMITS.videoMaxBytes : MEDIA_LIMITS.photoMaxBytes;
    if (meta.size > max) return "Um ficheiro passa o tamanho permitido.";
  }
  return null;
}

router.post("/generate", async (req: any, res) => {
  const input = validateGenerateInput(req.body);
  if (input.ok === false) return res.status(400).json({ message: input.error });
  const establishmentId = await resolveEstablishment(req.user.id, req.body?.establishmentId);
  if (establishmentId === undefined) return res.status(404).json({ message: "Negócio não encontrado." });
  const { platforms, media } = input.value;
  try {
    const problem = await checkUploadedMedia(req.user.id, media);
    if (problem) return res.status(400).json({ message: problem, code: "media_invalid" });
  } catch (error: any) {
    console.error("[social] confirmar ficheiros falhou:", error?.message || error);
    return res.status(502).json({ message: "Não foi possível confirmar os ficheiros. Tente outra vez.", code: "media_check_failed" });
  }
  const slot = await guard(req, res);
  if (slot === null) return;
  try {
    const model = mainModel();
    const profile = await effectiveProfile(req.user, establishmentId);
    const seo = await seoContext(req.user, establishmentId);
    const started = Date.now();
    let attempts = 1;
    const withMedia = media.length > 0;
    // O Gemini lê as fotos e o vídeo diretamente do Google Cloud Storage (gs://), sem passarem pela Vercel.
    const contents = withMedia
      ? [{ role: "user", parts: [
        { text: buildDraftsPrompt(input.value, profile, seo) },
        ...media.map((m) => ({ fileData: { fileUri: gsUri(m.objectName), mimeType: m.type } })),
      ] }]
      : buildDraftsPrompt(input.value, profile, seo);
    try {
      const run = await withAiRetry((ms) => withTimeout(requireGenAI().models.generateContent({
        model,
        contents: contents as any,
        config: {
          systemInstruction: DRAFTS_SYSTEM_INSTRUCTION,
          responseMimeType: "application/json",
          responseSchema: draftsResponseSchema(platforms, withMedia) as any,
          ...thinkingConfigFor(model),
        },
      }), ms), withMedia ? { budgetMs: MEDIA_AI_BUDGET_MS } : undefined);
      attempts = run.attempts;
      const response = run.value;
      const usage = usageFromResponse(response);
      const parsed = parseDraftsResponse(response.text, platforms, profileHashtags(profile.hashtags));
      logGeneration({ kind: withMedia ? "drafts_media" : "drafts", model, userId: req.user.id, ms: Date.now() - started, attempts, usage, ok: parsed.ok, error: parsed.ok === false ? parsed.error : undefined });
      if (parsed.ok === false) {
        await release(req.user.id, slot);
        return res.status(502).json({ message: parsed.error, code: "ai_bad_output" });
      }
      const mediaDescription = withMedia ? parseMediaDescription(response.text) : "";
      const savedMedia = media.map((m) => ({ objectName: m.objectName, type: m.type, name: m.name }));
      const row = await saveGeneration(req.user.id, slot, {
        kind: "drafts", idea: input.value.idea, tone: input.value.tone,
        language: input.value.language,
        result: { drafts: parsed.value, model, usage, attempts, ms: Date.now() - started, platforms, media: savedMedia, mediaDescription },
      });
      res.json({ id: row.id, createdAt: row.createdAt, drafts: parsed.value, media: savedMedia, mediaDescription });
    } catch (error: any) {
      logGeneration({ kind: withMedia ? "drafts_media" : "drafts", model, userId: req.user.id, ms: Date.now() - started, attempts: Number(error?.aiAttempts) || attempts, usage: NO_USAGE, ok: false, error: String(error?.message || error) });
      throw error;
    }
  } catch (error: any) {
    await release(req.user.id, slot);
    return aiError(res, "generate", error);
  }
});

// RJ-16.1 «Transformar em post»: só avaliações de 4 ou 5 estrelas dos negócios da conta.
router.post("/from-review", async (req: any, res) => {
  const input = validateFromReviewInput(req.body);
  if (input.ok === false) return res.status(400).json({ message: input.error });
  const owned = await ownedEstablishments(req.user.id);
  const [review] = await db.select().from(reviews).where(eq(reviews.id, input.value.reviewId));
  if (!review || !owned.some((e) => e.id === review.establishmentId)) return res.status(404).json({ message: "Avaliação não encontrada." });
  if (!canTurnIntoPost(review.rating, review.reviewText)) {
    return res.status(400).json({ message: "Só avaliações de 4 ou 5 estrelas, com texto, podem passar a post.", code: "review_not_eligible" });
  }
  const slot = await guard(req, res);
  if (slot === null) return;
  try {
    const model = mainModel();
    const profile = await effectiveProfile(req.user, review.establishmentId);
    const seo = await seoContext(req.user, review.establishmentId ?? null);
    const customer = customerDisplayName(review.authorName, input.value.nameMode);
    const tone = input.value.tone || (profile.tone as any) || "warm";
    const started = Date.now();
    const run = await withAiRetry((ms) => withTimeout(requireGenAI().models.generateContent({
      model,
      contents: buildReviewPostPrompt({
        reviewText: String(review.reviewText), rating: Number(review.rating), customer, platform: review.platform,
        networks: input.value.networks, language: input.value.language, tone,
      }, profile, seo),
      config: {
        systemInstruction: DRAFTS_SYSTEM_INSTRUCTION,
        responseMimeType: "application/json",
        responseSchema: reviewPostResponseSchema(input.value.networks) as any,
        ...thinkingConfigFor(model),
      },
    }), ms));
    const usage = usageFromResponse(run.value);
    const parsed = parseReviewPostResponse(run.value.text, input.value.networks, profileHashtags(profile.hashtags));
    logGeneration({ kind: "review_post", model, userId: req.user.id, ms: Date.now() - started, attempts: run.attempts, usage, ok: parsed.ok, error: parsed.ok === false ? parsed.error : undefined });
    if (parsed.ok === false) {
      await release(req.user.id, slot);
      return res.status(502).json({ message: parsed.error, code: "ai_bad_output" });
    }
    // Fica nas «Gerações anteriores» como as outras (kind drafts), com a origem guardada.
    const idea = `${customer ? `${customer}: ` : ""}«${String(review.reviewText).slice(0, 300)}»`;
    const row = await saveGeneration(req.user.id, slot, {
      kind: "drafts", idea, tone, language: input.value.language,
      result: { drafts: parsed.value, model, usage, attempts: run.attempts, ms: Date.now() - started, source: { reviewId: review.id, nameMode: input.value.nameMode } },
    });
    res.json({ id: row.id, createdAt: row.createdAt, idea, tone, language: input.value.language, drafts: parsed.value });
  } catch (error: any) {
    await release(req.user.id, slot);
    return aiError(res, "from-review", error);
  }
});

router.post("/translate", async (req: any, res) => {
  const input = validateTranslateInput(req.body);
  if (input.ok === false) return res.status(400).json({ message: input.error });
  try {
    const model = mainModel();
    const started = Date.now();
    const run = await withAiRetry((ms) => withTimeout(requireGenAI().models.generateContent({
      model,
      contents: buildTranslatePrompt(input.value),
      config: { ...thinkingConfigFor(model) },
    }), ms));
    const response = run.value;
    logGeneration({ kind: "translate", model, userId: req.user.id, ms: Date.now() - started, attempts: run.attempts, usage: usageFromResponse(response), ok: true });
    const text = String(response.text || "").replace(/```[a-z]*\n?/gi, "").trim();
    if (!text) return res.status(502).json({ message: "A tradução veio vazia. Tente outra vez.", code: "ai_bad_output" });
    res.json({ text });
  } catch (error: any) {
    return aiError(res, "translate", error);
  }
});

/** O modelo de imagem só existe na região "global"; o cliente principal usa a região da UE. */
let imageClient: GoogleGenAI | null = null;
function getImageClient(): GoogleGenAI {
  if (imageClient) return imageClient;
  const cfg = genAIConfig();
  if (!cfg.configured) return requireGenAI();
  const options = cfg.options.vertexai && cfg.options.project ? { ...cfg.options, location: "global" } : cfg.options;
  imageClient = withAiBudget(new GoogleGenAI(options as any));
  return imageClient;
}

/**
 * Pede uma imagem à IA. Às vezes responde sem imagem nenhuma (23/12/2026: 1 em cada poucas): repete-se logo, uma vez e se
 * houver tempo, sem gastar outra geração. Quando recusa por segurança não se repete: a resposta seria a mesma.
 */
async function askImage(model: string, contents: string, aspectRatio: string) {
  let last: { parts: any[]; image: ReturnType<typeof decodeImagePart>; usage: AiUsage } | null = null;
  const usage = { ...NO_USAGE };
  try {
    const { attempts } = await withAiRetry(async (ms) => {
      const response: any = await withTimeout(getImageClient().models.generateContent({
        model, contents, config: { responseModalities: ["IMAGE", "TEXT"], imageConfig: { aspectRatio } } as any,
      }), ms);
      const u = usageFromResponse(response);
      for (const k of Object.keys(usage) as (keyof AiUsage)[]) usage[k] += u[k];
      const parts = response?.candidates?.[0]?.content?.parts || [];
      last = { parts, image: decodeImagePart(parts.find((p: any) => p?.inlineData?.data)), usage };
      if (last.image.ok === false && !refusedImage(response)) throw Object.assign(new Error("ai_no_image"), { code: NO_IMAGE });
    });
    return { ...last!, attempts };
  } catch (error: any) {
    if (error?.code === NO_IMAGE) return { ...last!, attempts: Number(error.aiAttempts) || 1 };
    // Uma das tentativas teve resposta (sem imagem) antes da recusa: essa foi feita, e conta no teto do carrossel.
    if (last && error && typeof error === "object") error.aiAnswered = true;
    throw error;
  }
}

router.post("/image", async (req: any, res) => {
  const input = validateImageInput(req.body);
  if (input.ok === false) return res.status(400).json({ message: input.error });
  const language = SOCIAL_LANGUAGES[String(req.body?.language)] ? String(req.body.language) : "pt-PT";
  const network = networkLabel(req.body?.network);
  const slot = await guard(req, res);
  if (slot === null) return;
  const model = process.env.SOCIAL_IMAGE_MODEL || DEFAULT_IMAGE_MODEL;
  const started = Date.now();
  let attempts = 1;
  try {
    const run = await askImage(model, buildImagePromptWithAlt(buildImagePrompt(input.value.prompt), language), input.value.aspectRatio);
    attempts = run.attempts;
    const { parts, image, usage } = run;
    logGeneration({ kind: "image", model, userId: req.user.id, ms: Date.now() - started, attempts, usage, ok: image.ok, error: image.ok === false ? image.error : undefined });
    if (image.ok === false) {
      await release(req.user.id, slot);
      return res.status(502).json({ message: "A IA não devolveu imagem. Tente outra descrição.", code: "ai_no_image" });
    }
    const img = image as { mime: string; bytes: Buffer };
    const altText = altTextFromParts(parts, input.value.prompt);
    await saveGeneration(req.user.id, slot, {
      kind: "image", idea: input.value.prompt, language,
      result: { aspectRatio: input.value.aspectRatio, model, usage, attempts, ms: Date.now() - started, altText, network },
    });
    // Se a imagem não ficar guardada, a geração sai (em baixo): o ecrã diz «Não foi descontada nenhuma geração».
    const { rows } = await pool.query(
      "INSERT INTO social_images (user_id, generation_id, mime, data, alt_text) VALUES ($1, $2, $3, $4, $5) RETURNING id",
      [req.user.id, slot, img.mime, img.bytes, altText],
    );
    const expiresAt = Math.floor(Date.now() / 1000) + IMAGE_LINK_TTL_S;
    res.json({ id: rows[0].id, imageUrl: signImageLink(rows[0].id, req.user.id, expiresAt, imageSecret()), altText });
  } catch (error: any) {
    logGeneration({ kind: "image", model, userId: req.user.id, ms: Date.now() - started, attempts: Number(error?.aiAttempts) || attempts, usage: NO_USAGE, ok: false, error: String(error?.message || error) });
    await release(req.user.id, slot);
    return aiError(res, "image", error);
  }
});

// ---- Ideias em tendência (maqueta aprovada a 08/12/2026) --------------------------------------

const isFreePlan = (user: any) => normalizePlan(user?.subscriptionPlan || user?.selectedPlan) === "trial";
const isAdminUser = (user: any) => !!(user?.isAdmin || user?.isSuperAdmin);

/** Pesquisas de tendências feitas (mês, dia e último minuto). Não contam como gerações. */
async function trendsCounts(userId: number, on: On = db) {
  const { rows } = await on.execute(withParams(
    // As falhadas contam para os travões por dia e por minuto (a pesquisa Google paga-se na mesma), mas
    // não gastam as 3 do plano gratuito (revisor de PR, #133).
    `SELECT count(*) FILTER (WHERE created_at >= $2 AND COALESCE(result->>'failed', '') <> 'true')::int AS month,
            count(*) FILTER (WHERE created_at >= now() - interval '1 day')::int AS day,
            count(*) FILTER (WHERE created_at >= now() - interval '1 minute')::int AS minute
       FROM social_generations WHERE user_id = $1 AND kind = 'trends'`,
    [userId, monthStartUtc().toISOString()],
  )) as any;
  return { usedMonth: Number(rows[0]?.month || 0), usedDay: Number(rows[0]?.day || 0), usedMinute: Number(rows[0]?.minute || 0) };
}

async function trendsUsage(user: any) {
  const c = await trendsCounts(user.id);
  const free = isFreePlan(user) && !isAdminUser(user);
  return { limit: free ? TRENDS_LIMITS.freePerMonth : -1, used: c.usedMonth, remaining: free ? Math.max(0, TRENDS_LIMITS.freePerMonth - c.usedMonth) : -1 };
}

router.post("/trends", async (req: any, res) => {
  const input = validateTrendsInput(req.body);
  if (input.ok === false) return res.status(400).json({ message: input.error });
  const establishmentId = await resolveEstablishment(req.user.id, req.body?.establishmentId);
  if (establishmentId === undefined) return res.status(404).json({ message: "Negócio não encontrado." });
  // Reserva a pesquisa antes de chamar a IA: dois pedidos em paralelo não passam o limite nem se recusam um ao outro.
  let remaining = -1;
  const reserved = await reserve(req.user.id, {
    kind: "trends", idea: input.value.sector || null, language: input.value.language, result: { pending: true },
  }, (c) => {
    const quota = trendsQuota({ isFree: isFreePlan(req.user), isAdmin: isAdminUser(req.user), ...c });
    remaining = quota.remaining;
    return quota.allowed === false ? quota.reason : null;
  }, trendsCounts);
  if ("refused" in reserved) {
    const reason = reserved.refused;
    return res.status(429).json(reason === "free_limit"
      ? { message: "Já usou as 3 pesquisas de tendências do plano gratuito. Nos planos pagos não há limite.", code: "trends_free_limit" }
      : reason === "daily"
        ? { message: "Chegou ao limite de 20 pesquisas de tendências em 24 horas. Tente mais tarde.", code: "trends_daily_limit" }
        : { message: "Demasiados pedidos seguidos. Aguarde um minuto.", code: "trends_burst" });
  }
  // A IA falhou: fica marcada como falhada (conta nos travões, porque a pesquisa Google paga-se na mesma).
  const markFailed = () => pool.query(`UPDATE social_generations SET result = '{"failed":true}'::jsonb WHERE id = $1 AND user_id = $2 AND kind = 'trends'`, [reserved.id, req.user.id])
    .catch((e: any) => console.error("[social] tendências: marcar como falhada falhou:", e?.message || e));
  const model = mainModel();
  const started = Date.now();
  try {
    const seo = await seoContext(req.user, establishmentId);
    const run = await withAiRetry((ms) => withTimeout(requireGenAI().models.generateContent({
      model,
      contents: buildTrendsPrompt({ ...input.value, businessType: String(seo?.businessType || "") }),
      config: { tools: [{ googleSearch: {} }], ...thinkingConfigFor(model) } as any,
    }), ms));
    const usage = usageFromResponse(run.value);
    const parsed = parseTrends(run.value.text);
    logGeneration({ kind: "trends", model, userId: req.user.id, ms: Date.now() - started, attempts: run.attempts, usage, ok: parsed.ok, error: parsed.ok === false ? parsed.error : undefined });
    if (parsed.ok === false) {
      await markFailed();
      return res.status(502).json({ message: parsed.error, code: "ai_bad_output" });
    }
    const grounding = groundingFrom(run.value);
    await pool.query("UPDATE social_generations SET result = $3::jsonb WHERE id = $1 AND user_id = $2",
      [reserved.id, req.user.id, JSON.stringify({ trends: parsed.value, ...input.value, sources: grounding.sources, queries: grounding.queries, model, usage, ms: Date.now() - started })]);
    res.json({ trends: parsed.value, sources: grounding.sources, queries: grounding.queries, searchSuggestions: grounding.searchSuggestions, remaining });
  } catch (error: any) {
    await markFailed();
    logGeneration({ kind: "trends", model, userId: req.user.id, ms: Date.now() - started, attempts: Number(error?.aiAttempts) || 1, usage: NO_USAGE, ok: false, error: String(error?.message || error) });
    return aiError(res, "trends", error);
  }
});

// ---- Carrossel do Instagram (maqueta aprovada a 08/12/2026) -----------------------------------

const carouselNotInPlan = (res: any) => res.status(403).json({
  message: "O carrossel do Instagram está nos planos Profissional e Agência.",
  code: "social_carousel_plan",
});

/** Carrossel desta conta (null se não existir ou for de outra pessoa). */
async function loadCarousel(userId: number, rawId: unknown) {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) return null;
  const [row] = await db.select({ id: socialGenerations.id, language: socialGenerations.language, result: socialGenerations.result })
    .from(socialGenerations)
    .where(and(eq(socialGenerations.id, id), eq(socialGenerations.userId, userId), eq(socialGenerations.kind, "carousel")));
  return row || null;
}

/** Endereços assinados das imagens já feitas (posição → imagem). */
async function carouselImages(userId: number, imageIds: (number | null)[]) {
  const ids = imageIds.filter((v): v is number => Number.isInteger(v));
  if (!ids.length) return imageIds.map(() => null);
  const { rows } = await pool.query("SELECT id, alt_text AS \"altText\" FROM social_images WHERE user_id = $1 AND id = ANY($2::int[])", [userId, ids]);
  const byId = new Map(rows.map((r: any) => [Number(r.id), r]));
  const expiresAt = Math.floor(Date.now() / 1000) + IMAGE_LINK_TTL_S;
  return imageIds.map((id) => {
    const r: any = id == null ? null : byId.get(Number(id));
    return r ? { id: Number(r.id), imageUrl: signImageLink(Number(r.id), userId, expiresAt, imageSecret()), altText: r.altText || "" } : null;
  });
}

const publicSlides = (plan: CarouselPlan) => plan.slides.map((s) => ({ overlayText: s.overlayText, description: s.description }));

router.post("/carousel", async (req: any, res) => {
  if (!carouselAllowed(req.user)) return carouselNotInPlan(res);
  const input = validateCarouselInput(req.body);
  if (input.ok === false) return res.status(400).json({ message: input.error });
  // Rascunho (textos) a que o carrossel pertence: tem de ser desta conta.
  let draftsId: number | null = null;
  if (req.body?.draftsId != null) {
    draftsId = Number(req.body.draftsId);
    const [own] = Number.isInteger(draftsId) ? await db.select({ id: socialGenerations.id }).from(socialGenerations)
      .where(and(eq(socialGenerations.id, draftsId), eq(socialGenerations.userId, req.user.id), eq(socialGenerations.kind, "drafts"))) : [];
    if (!own) return res.status(404).json({ message: "Rascunho não encontrado." });
  }
  const slot = await guard(req, res);
  if (slot === null) return;
  const model = mainModel();
  const started = Date.now();
  let attempts = 1;
  try {
    const run = await withAiRetry((ms) => withTimeout(requireGenAI().models.generateContent({
      model,
      contents: buildCarouselPlanPrompt(input.value),
      config: { responseMimeType: "application/json", responseSchema: carouselPlanSchema(input.value.slides) as any, ...thinkingConfigFor(model) },
    }), ms));
    attempts = run.attempts;
    const usage = usageFromResponse(run.value);
    const plan = parseCarouselPlan(run.value.text || "", input.value.slides);
    logGeneration({ kind: "carousel_plan", model, userId: req.user.id, ms: Date.now() - started, attempts, usage, ok: plan.ok, error: plan.ok === false ? plan.error : undefined });
    if (plan.ok === false) {
      await release(req.user.id, slot);
      return res.status(502).json({ message: plan.error, code: "ai_bad_output" });
    }
    const n = input.value.slides;
    const row = await saveGeneration(req.user.id, slot, {
      kind: "carousel", idea: input.value.idea, language: input.value.language,
      result: { ...plan.value, aspectRatio: CAROUSEL_LIMITS.aspectRatio, images: Array(n).fill(null), attempts: Array(n).fill(0), draftsId, model, usage, ms: Date.now() - started },
    });
    if (draftsId) {
      await pool.query("UPDATE social_generations SET result = jsonb_set(COALESCE(result, '{}'::jsonb), '{carouselId}', to_jsonb($1::int)) WHERE id = $2 AND user_id = $3", [row.id, draftsId, req.user.id]);
    }
    res.json({ id: row.id, aspectRatio: CAROUSEL_LIMITS.aspectRatio, attemptsPerSlide: CAROUSEL_LIMITS.attemptsPerSlide, callsLeft: carouselCallCap(n), slides: publicSlides(plan.value) });
  } catch (error: any) {
    logGeneration({ kind: "carousel_plan", model, userId: req.user.id, ms: Date.now() - started, attempts: Number(error?.aiAttempts) || attempts, usage: NO_USAGE, ok: false, error: String(error?.message || error) });
    await release(req.user.id, slot);
    return aiError(res, "carousel", error);
  }
});

router.get("/carousel/:id", async (req: any, res) => {
  const row = await loadCarousel(req.user.id, req.params.id);
  if (!row) return res.status(404).json({ message: "Carrossel não encontrado." });
  const result = (row.result || {}) as any;
  const plan = { style: result.style || "", slides: result.slides || [] } as CarouselPlan;
  const images = await carouselImages(req.user.id, result.images || []);
  res.json({
    id: row.id, aspectRatio: result.aspectRatio || CAROUSEL_LIMITS.aspectRatio, attemptsPerSlide: CAROUSEL_LIMITS.attemptsPerSlide,
    callsLeft: carouselCallsLeft((result.slides || []).length, result.calls),
    slides: publicSlides(plan).map((s, i) => ({ ...s, image: images[i] || null, attempts: Number(result.attempts?.[i] || 0) })),
  });
});

router.post("/carousel/:id/slides/:index/image", async (req: any, res) => {
  if (!carouselAllowed(req.user)) return carouselNotInPlan(res);
  const row = await loadCarousel(req.user.id, req.params.id);
  if (!row) return res.status(404).json({ message: "Carrossel não encontrado." });
  const result = (row.result || {}) as any;
  const slides: CarouselPlan["slides"] = result.slides || [];
  const index = Number(req.params.index);
  if (!Number.isInteger(index) || index < 0 || index >= slides.length) return res.status(400).json({ message: "Imagem do carrossel inválida." });
  // Reserva a tentativa e uma chamada do carrossel numa só instrução: dois pedidos em paralelo não passam os limites.
  const reserved = await pool.query(RESERVE_IMAGE_SQL, [row.id, req.user.id, index, CAROUSEL_LIMITS.attemptsPerSlide, carouselCallCap(slides.length)]);
  if (!reserved.rows.length) {
    // Lido de novo: com pedidos em paralelo, o valor de antes da reserva pode estar desatualizado.
    const now = (await loadCarousel(req.user.id, row.id))?.result as any;
    const callsLeft = carouselCallsLeft(slides.length, now?.calls);
    return res.status(429).json(callsLeft === 0
      ? { message: "Este carrossel já usou todas as tentativas de imagens. Crie um carrossel novo.", code: "social_carousel_calls", callsLeft }
      : { message: `Esta imagem já foi feita ${CAROUSEL_LIMITS.attemptsPerSlide} vezes. Escolha a que prefere ou retire-a.`, code: "social_carousel_attempts", callsLeft });
  }
  const used = Number(reserved.rows[0].used);
  const callsLeft = carouselCallsLeft(slides.length, reserved.rows[0].calls);
  const giveBack = (free = false) => pool.query(free ? GIVE_BACK_CALL_SQL : GIVE_BACK_ATTEMPT_SQL, [row.id, req.user.id, index]).catch(() => undefined);
  const language = row.language || "pt-PT";
  const model = process.env.SOCIAL_IMAGE_MODEL || DEFAULT_IMAGE_MODEL;
  const started = Date.now();
  let attempts = 1;
  try {
    const prompt = buildCarouselImagePrompt({ style: result.style || "" }, slides[index], index, slides.length, language);
    const run = await askImage(model, buildImagePromptWithAlt(prompt, language), CAROUSEL_LIMITS.aspectRatio);
    attempts = run.attempts;
    const { parts, image, usage } = run;
    logGeneration({ kind: "carousel_image", model, userId: req.user.id, ms: Date.now() - started, attempts, usage, ok: image.ok, error: image.ok === false ? image.error : undefined });
    if (image.ok === false) {
      await giveBack();
      return res.status(502).json({ message: "A IA não devolveu imagem. Tente outra vez.", code: "ai_no_image", callsLeft });
    }
    const img = image as { mime: string; bytes: Buffer };
    const altText = slides[index].description || altTextFromParts(parts, slides[index].imagePrompt);
    const { rows } = await pool.query(
      "INSERT INTO social_images (user_id, generation_id, mime, data, alt_text) VALUES ($1, $2, $3, $4, $5) RETURNING id",
      [req.user.id, row.id, img.mime, img.bytes, altText],
    );
    const imageId = Number(rows[0].id);
    await pool.query(SET_IMAGE_SQL, [row.id, req.user.id, index, imageId]);
    const expiresAt = Math.floor(Date.now() / 1000) + IMAGE_LINK_TTL_S;
    res.json({ index, id: imageId, imageUrl: signImageLink(imageId, req.user.id, expiresAt, imageSecret()), altText, attemptsLeft: Math.max(0, CAROUSEL_LIMITS.attemptsPerSlide - used), callsLeft });
  } catch (error: any) {
    const free = isAiBusy(error) && !error?.aiAnswered;
    await giveBack(free);
    logGeneration({ kind: "carousel_image", model, userId: req.user.id, ms: Date.now() - started, attempts: Number(error?.aiAttempts) || attempts, usage: NO_USAGE, ok: false, error: String(error?.message || error) });
    return aiError(res, "carousel image", error, { callsLeft: free ? callsLeft + 1 : callsLeft });
  }
});

// ---- Vídeo com IA (Veo) ------------------------------------------------------------------------

const DEFAULT_VIDEO_MODEL = "veo-3.1-fast-generate-001";
const videoModel = () => process.env.SOCIAL_VIDEO_MODEL || DEFAULT_VIDEO_MODEL;

/** O Veo grava no bucket (gs://), por isso precisa do Agent Platform (Vertex) e do bucket do Social. */
function isVideoConfigured(): boolean {
  const cfg = genAIConfig();
  return videoConfigured({ mediaStore: isMediaStoreConfigured(), configured: cfg.configured, options: cfg.options });
}

/** O Veo só existe em algumas regiões; SOCIAL_VIDEO_LOCATION muda-a sem mexer no código.
 *  A Política de Privacidade (versão 2026-12-10) diz us-central1: mudar a região obriga a mudar a política. */
let videoClient: GoogleGenAI | null = null;
function getVideoClient(): GoogleGenAI {
  if (videoClient) return videoClient;
  const cfg = genAIConfig();
  videoClient = withAiBudget(new GoogleGenAI({ ...(cfg.options as any), location: process.env.SOCIAL_VIDEO_LOCATION || "us-central1" }));
  return videoClient;
}

function videoUsage(user: any, videosThisMonth: number) {
  const cap = videoMonthlyCap(user);
  return {
    enabled: isVideoConfigured(),
    allowed: cap !== 0,
    cap,
    used: videosThisMonth,
    remaining: cap === -1 ? -1 : Math.max(0, cap - videosThisMonth),
    cost: VIDEO_LIMITS.cost,
  };
}

const startClip = (input: { prompt: string; aspectRatio: string; folder: string }) => getVideoClient().models.generateVideos({
  model: videoModel(),
  prompt: input.prompt,
  config: {
    numberOfVideos: 1, durationSeconds: VIDEO_LIMITS.clipSeconds, aspectRatio: input.aspectRatio, resolution: VIDEO_LIMITS.resolution,
    generateAudio: true, negativePrompt: VIDEO_NEGATIVE_PROMPT, outputGcsUri: gsUri(`${input.folder}part1/`),
  },
});

const startExtend = (input: { prompt: string; clipUri: string; folder: string }) => getVideoClient().models.generateVideos({
  model: videoModel(),
  prompt: input.prompt,
  video: { uri: input.clipUri, mimeType: "video/mp4" },
  config: { numberOfVideos: 1, generateAudio: true, negativePrompt: VIDEO_NEGATIVE_PROMPT, outputGcsUri: gsUri(`${input.folder}part2/`) },
});

async function readOperation(name: string) {
  const op = new GenerateVideosOperation();
  op.name = name;
  return viewOperation(await withTimeout(getVideoClient().operations.getVideosOperation({ operation: op }), 20_000));
}

/** Vídeo desta publicação e rede ainda a ser feito, se houver. Os parados há mais tempo do que o prazo não contam. */
async function runningVideo(userId: number, draftsId: number, network: string, on: On = db): Promise<number | null> {
  const { rows } = await on.execute(withParams(
    `SELECT id FROM social_generations WHERE user_id = $1 AND kind = 'video' AND result->>'draftsId' = $2 AND result->>'network' = $3
       AND result->>'status' IN ('part1', 'extending', 'part2') AND created_at > now() - ($4::int * interval '1 minute') ORDER BY id DESC LIMIT 1`,
    [userId, String(draftsId), network, VIDEO_LIMITS.staleMinutes],
  )) as any;
  return rows[0] ? Number(rows[0].id) : null;
}

const videoNotInPlan = (res: any) => res.status(403).json({ message: "O vídeo com IA está nos planos Profissional e Agência.", code: "social_video_plan" });

router.post("/video", async (req: any, res) => {
  if (!isVideoConfigured()) return res.status(503).json({ message: "O vídeo com IA ainda não está disponível.", code: "video_not_configured" });
  if (videoMonthlyCap(req.user) === 0) return videoNotInPlan(res);
  const input = validateVideoInput(req.body);
  if (input.ok === false) return res.status(400).json({ message: input.error });
  if (input.value.draftsId) {
    const [own] = await db.select({ id: socialGenerations.id }).from(socialGenerations)
      .where(and(eq(socialGenerations.id, input.value.draftsId), eq(socialGenerations.userId, req.user.id), eq(socialGenerations.kind, "drafts")));
    if (!own) return res.status(404).json({ message: "Rascunho não encontrado." });
  }
  const folder = videoFolder(req.user.id, randomUUID());
  // Reserva antes de chamar a IA. Conta já 5 gerações.
  const reserved = await reserve(req.user.id, {
    kind: "video", idea: input.value.idea, language: input.value.language,
    result: { status: "part1", pending: true, network: input.value.network, aspectRatio: input.value.aspectRatio, hint: input.value.hint, draftsId: input.value.draftsId, folder, model: videoModel(), startedAt: new Date().toISOString() },
  }, (u: Awaited<ReturnType<typeof usage>> & { running: number | null }) => {
    if (u.running) return "running";
    const quota = videoQuota({ cap: videoMonthlyCap(req.user), videosThisMonth: u.videosThisMonth, generationLimit: socialMonthlyLimit(req.user), generationsUsed: u.usedThisMonth });
    return quota.allowed === false ? quota.reason : u.usedLastMinute >= BURST_PER_MINUTE ? "burst" : null;
  }, async (userId, on) => ({ ...(await usage(userId, on)), running: input.value.draftsId ? await runningVideo(userId, input.value.draftsId, input.value.network, on) : null }));
  if ("refused" in reserved) {
    // Já se está a fazer um para esta publicação e rede (a resposta perdeu-se e a pessoa voltou a pedir): devolve esse, sem gastar outra vez.
    if (reserved.refused === "running") {
      const row = await runningVideo(req.user.id, input.value.draftsId!, input.value.network).then((id) => (id ? loadVideo(req.user.id, id) : null));
      return row ? res.json({ ...publicVideo(row), pollSeconds: VIDEO_LIMITS.pollSeconds }) : res.status(409).json({ message: "O vídeo acabou de ficar pronto. Abra outra vez a publicação.", code: "video_just_finished" });
    }
    if (reserved.refused === "plan") return videoNotInPlan(res);
    if (reserved.refused === "videos") return res.status(429).json({ message: "Chegou ao limite de vídeos do seu plano este mês.", code: "social_video_limit" });
    if (reserved.refused === "generations") return res.status(429).json({ message: `Não tem gerações suficientes este mês (um vídeo gasta ${VIDEO_LIMITS.cost}).`, code: "social_monthly_limit" });
    return res.status(429).json({ message: "Demasiados pedidos seguidos. Aguarde um minuto.", code: "social_burst" });
  }
  const markFailed = (reason: string) => pool.query(`UPDATE social_generations SET result = result || jsonb_build_object('status', 'failed', 'reason', $3::text) WHERE id = $1 AND user_id = $2 AND kind = 'video'`, [reserved.id, req.user.id, reason])
    .catch((e: any) => console.error("[social] vídeo: marcar como falhado falhou:", e?.message || e));
  const started = Date.now();
  try {
    const op = await withTimeout(startClip({ prompt: buildVideoPrompt(input.value), aspectRatio: input.value.aspectRatio, folder }), 50_000);
    if (!op?.name) throw new Error("operação sem nome");
    await pool.query(ADVANCE_VIDEO_SQL, [reserved.id, req.user.id, "part1", JSON.stringify({ op1: op.name, pending: false })]);
    res.json({ id: reserved.id, status: "part1", ...videoProgress("part1"), pollSeconds: VIDEO_LIMITS.pollSeconds });
  } catch (error: any) {
    await markFailed("ai_error");
    logGeneration({ kind: "video_clip", model: videoModel(), userId: req.user.id, ms: Date.now() - started, attempts: 1, usage: NO_USAGE, ok: false, error: String(error?.message || error) });
    return aiError(res, "vídeo", error);
  }
});

async function loadVideo(userId: number, id: unknown) {
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) return null;
  const [row] = await db.select().from(socialGenerations)
    .where(and(eq(socialGenerations.id, n), eq(socialGenerations.userId, userId), eq(socialGenerations.kind, "video")));
  return row || null;
}

/** Endereço de leitura (15 min) do vídeo final, só se for da pasta deste vídeo. */
function videoUrl(result: any): string | null {
  const bucket = mediaBucket();
  if (!bucket || !result?.objectName) return null;
  const objectName = videoObjectFromUri(`gs://${bucket}/${result.objectName}`, bucket, String(result.folder || ""));
  return objectName ? readUrlFor(objectName) : null;
}

const publicVideo = (row: any) => {
  const r = (row.result || {}) as any;
  const status = String(r.status || "failed") as VideoStatus;
  return {
    id: row.id, status, ...videoProgress(status), aspectRatio: r.aspectRatio || "9:16", network: r.network || null,
    createdAt: row.createdAt, idea: row.idea || "",
    url: status === "done" ? videoUrl(r) : null,
    message: status === "failed" ? VIDEO_FAIL_MESSAGES[r.reason] || VIDEO_FAIL_MESSAGES.ai_error : null,
  };
};

/**
 * Faz o vídeo avançar no Google (clipe → extensão → pronto, ou falhado). Corre quando o ecrã pergunta,
 * quando se abre «Imagens» e quando o painel volta a abrir: um vídeo nunca depende de o ecrã ficar aberto.
 */
async function advanceVideo(userId: number, row: any): Promise<any> {
  const r = (row.result || {}) as any;
  const status = String(r.status) as VideoStatus;
  if (status === "done" || status === "failed" || !isVideoConfigured()) return row;
  const startedAt = new Date(r.phaseAt || r.startedAt || row.createdAt);
  const opName = status === "part1" ? r.op1 : status === "part2" ? r.op2 : null;
  let op = null;
  if (opName) {
    try {
      op = await readOperation(String(opName));
    } catch (error: any) {
      console.error("[social] vídeo: ler a operação falhou:", error?.message || error);
      // A Google não responde sobre este vídeo: tenta outra vez na próxima pergunta, até ao prazo.
      op = null;
    }
  }
  const action = nextVideoAction({ status, startedAt, createdAt: new Date(row.createdAt), op });
  const bucket = mediaBucket() || "";
  const folder = String(r.folder || "");
  const fail = (reason: string, from: VideoStatus) => pool.query(ADVANCE_VIDEO_SQL, [row.id, userId, from, JSON.stringify({ status: "failed", reason })]);
  if (action.type === "fail") {
    const detail = videoFailDetail(action.reason, op);
    await pool.query(ADVANCE_VIDEO_SQL, [row.id, userId, status, JSON.stringify({ status: "failed", reason: action.reason, detail })]);
    logGeneration({ kind: status === "part1" ? "video_clip" : "video_extend", model: videoModel(), userId, ms: Date.now() - new Date(r.startedAt || row.createdAt).getTime(), attempts: 1, usage: NO_USAGE, ok: false, error: detail });
  } else if (action.type === "extend") {
    const clip = videoObjectFromUri(action.clipUri, bucket, folder);
    if (!clip) {
      await fail("no_video", "part1");
    } else {
      // Só um pedido pede a extensão: os outros perdem esta corrida e continuam à espera.
      const claim = await pool.query(ADVANCE_VIDEO_SQL, [row.id, userId, "part1", JSON.stringify({ status: "extending", clipObject: clip, phaseAt: new Date().toISOString() })]);
      if (claim.rowCount) {
        const started = Date.now();
        try {
          const op2 = await withTimeout(startExtend({ prompt: buildExtendPrompt({ idea: row.idea || "", hint: r.hint || "" }), clipUri: gsUri(clip), folder }), 50_000);
          if (!op2?.name) throw new Error("operação sem nome");
          await pool.query(ADVANCE_VIDEO_SQL, [row.id, userId, "extending", JSON.stringify({ status: "part2", op2: op2.name })]);
          // Clipe de 8 s pronto (tempo desde o pedido); a extensão regista-se quando acabar.
          logGeneration({ kind: "video_clip", model: videoModel(), userId, ms: Date.now() - startedAt.getTime(), attempts: 1, usage: NO_USAGE, ok: true });
        } catch (error: any) {
          await fail("ai_error", "extending");
          logGeneration({ kind: "video_extend", model: videoModel(), userId, ms: Date.now() - started, attempts: 1, usage: NO_USAGE, ok: false, error: String(error?.message || error) });
        }
      }
    }
  } else if (action.type === "finish") {
    const finalObject = videoObjectFromUri(action.uri, bucket, folder);
    if (!finalObject) await fail("no_video", "part2");
    else {
      await pool.query(ADVANCE_VIDEO_SQL, [row.id, userId, "part2", JSON.stringify({ status: "done", objectName: finalObject, doneAt: new Date().toISOString() })]);
      logGeneration({ kind: "video_extend", model: videoModel(), userId, ms: Date.now() - startedAt.getTime(), attempts: 1, usage: NO_USAGE, ok: true });
    }
  } else {
    return row;
  }
  return (await loadVideo(userId, row.id)) || row;
}

const IN_PROGRESS = (r: any) => !["done", "failed"].includes(String((r.result as any)?.status));

router.get("/video/:id", async (req: any, res) => {
  const row = await loadVideo(req.user.id, req.params.id);
  if (!row) return res.status(404).json({ message: "Vídeo não encontrado." });
  res.json(publicVideo(await advanceVideo(req.user.id, row)));
});

/** O vídeo mais recente deste rascunho e desta rede (o painel retoma-o ao abrir). */
router.get("/video", async (req: any, res) => {
  const draftsId = Number(req.query.draftsId);
  const network = String(req.query.network || "");
  if (!Number.isInteger(draftsId) || draftsId <= 0) return res.json({ video: null });
  const { rows } = await pool.query(
    `SELECT id FROM social_generations WHERE user_id = $1 AND kind = 'video' AND (result->>'draftsId')::int = $2 AND result->>'network' = $3
      AND created_at >= now() - interval '30 days' ORDER BY id DESC LIMIT 1`, [req.user.id, draftsId, network]);
  if (!rows.length) return res.json({ video: null });
  const row = await loadVideo(req.user.id, rows[0].id);
  res.json({ video: row ? publicVideo(await advanceVideo(req.user.id, row)) : null });
});

router.get("/videos", async (req: any, res) => {
  if (!isMediaStoreConfigured()) return res.json({ videos: [] });
  const rows = await db.select().from(socialGenerations)
    .where(and(eq(socialGenerations.userId, req.user.id), eq(socialGenerations.kind, "video"), gte(socialGenerations.createdAt, new Date(Date.now() - 30 * 86_400_000))))
    .orderBy(desc(socialGenerations.createdAt)).limit(60);
  // Os que ainda estão a ser feitos avançam aqui (no máximo 3 por abertura, para não demorar).
  const toAdvance = new Set(rows.filter(IN_PROGRESS).slice(0, 3).map((r: any) => r.id));
  const advanced = await Promise.all(rows.map((r: any) => (toAdvance.has(r.id) ? advanceVideo(req.user.id, r) : r)));
  res.json({ videos: advanced.filter((r: any) => (r.result as any)?.status === "done").map(publicVideo) });
});

// Biblioteca «Imagens» (maqueta aprovada a 30/11/2026): as imagens do utilizador, mais recentes primeiro.
router.get("/images", async (req: any, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 60, 1), 200);
  const { rows } = await pool.query(
    `SELECT i.id, i.mime, i.alt_text AS "altText", i.created_at AS "createdAt",
            g.result->>'aspectRatio' AS "aspectRatio", g.result->>'network' AS network
       FROM social_images i LEFT JOIN social_generations g ON g.id = i.generation_id
      WHERE i.user_id = $1 ORDER BY i.created_at DESC, i.id DESC LIMIT $2`,
    [req.user.id, limit],
  );
  const expiresAt = Math.floor(Date.now() / 1000) + IMAGE_LINK_TTL_S;
  res.json({ images: rows.map((r: any) => ({ ...r, url: signImageLink(r.id, req.user.id, expiresAt, imageSecret()) })) });
});

// GET /api/social/profile?establishmentId= -> perfil base, campos do negócio, efetivo e origem
router.get("/profile", async (req: any, res) => {
  const establishmentId = await resolveEstablishment(req.user.id, req.query.establishmentId);
  if (establishmentId === undefined) return res.status(404).json({ message: "Negócio não encontrado." });
  const base = (await loadFields(req.user.id, null)) || {};
  const own = establishmentId === null ? null : (await loadFields(req.user.id, establishmentId)) || {};
  const business = await businessLayer(req.user, establishmentId);
  const merged = withBusinessDefaults(mergeProfiles(base, own), business);
  res.json({ establishmentId, base, own, business, effective: merged.effective, sources: merged.sources });
});

// PUT /api/social/profile { establishmentId?, fields } -> null num campo apaga-o (negócio: volta ao base)
router.put("/profile", async (req: any, res) => {
  const establishmentId = await resolveEstablishment(req.user.id, req.body?.establishmentId);
  if (establishmentId === undefined) return res.status(404).json({ message: "Negócio não encontrado." });
  const patch = validateProfilePatch(req.body?.fields);
  if (patch.ok === false) return res.status(400).json({ message: patch.error });
  // Uma só instrução atómica: a base de dados junta o pedido ao que está gravado nesse momento.
  const next = await saveProfilePatch((text, params) => pool.query(text, params as any[]), req.user.id, establishmentId, patch.value);
  const base = establishmentId === null ? next : (await loadFields(req.user.id, null)) || {};
  const business = await businessLayer(req.user, establishmentId);
  const merged = withBusinessDefaults(mergeProfiles(base, establishmentId === null ? null : next), business);
  res.json({ establishmentId, base, own: establishmentId === null ? null : next, business, effective: merged.effective, sources: merged.sources });
});

// GET /api/social/profile/overview -> para a Agência: que campos cada negócio personalizou
router.get("/profile/overview", async (req: any, res) => {
  const owned = await ownedEstablishments(req.user.id);
  const rows = await db.select({ establishmentId: socialProfiles.establishmentId, fields: socialProfiles.fields })
    .from(socialProfiles).where(eq(socialProfiles.userId, req.user.id));
  const byId = new Map(rows.filter((r) => r.establishmentId !== null).map((r) => [r.establishmentId as number, (r.fields || {}) as SocialProfileFields]));
  res.json({
    businesses: owned.map((e) => {
      const f = byId.get(e.id) || {};
      return { id: e.id, name: e.name, own: PROFILE_FIELDS.filter((k) => !!f[k]) };
    }),
  });
});

router.get("/history", async (req: any, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 50);
  const rows = await db.select({
    id: socialGenerations.id, idea: socialGenerations.idea, tone: socialGenerations.tone,
    language: socialGenerations.language, result: socialGenerations.result, createdAt: socialGenerations.createdAt,
  }).from(socialGenerations)
    .where(and(eq(socialGenerations.userId, req.user.id), eq(socialGenerations.kind, "drafts")))
    .orderBy(desc(socialGenerations.createdAt))
    .limit(limit);
  res.json(rows.map((r) => ({
    ...r,
    drafts: (r.result as any)?.drafts || [],
    carouselId: (r.result as any)?.carouselId ?? null,
    media: (r.result as any)?.media || [],
    mediaDescription: (r.result as any)?.mediaDescription || "",
    result: undefined,
  })));
});

// ---------------------------------------------------------------------------------------------
// Calendário (maqueta aprovada a 21/12/2026): agendar publicações; lembrete na manhã do dia
// (server/services/social-schedule-service.ts, no agendamento diário).
// A imagem vai como endereço assinado novo (o do rascunho expira); só imagens da própria conta.
const scheduleRow = (r: typeof socialScheduledPosts.$inferSelect) => ({
  id: r.id, platform: r.platform, text: r.text, scheduledFor: r.scheduledFor,
  imageUrl: r.imageId ? signImageLink(r.imageId, r.userId, Math.floor(Date.now() / 1000) + IMAGE_LINK_TTL_S, imageSecret()) : null,
  status: r.status, establishmentId: r.establishmentId, remindedAt: r.remindedAt, publishedAt: r.publishedAt,
});
// Agência: o calendário mostra só o negócio escolhido (sem negócio = perfil base da conta).
const scheduleScope = (q: unknown) => {
  const n = Number(q);
  return Number.isInteger(n) && n > 0 ? eq(socialScheduledPosts.establishmentId, n) : isNull(socialScheduledPosts.establishmentId);
};

router.get("/schedule", async (req: any, res) => {
  const from = new Date(String(req.query.from || ""));
  const to = new Date(String(req.query.to || ""));
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to <= from || to.getTime() - from.getTime() > 62 * 86_400_000) {
    return res.status(400).json({ message: "Pedido inválido." });
  }
  const rows = await db.select().from(socialScheduledPosts)
    .where(and(eq(socialScheduledPosts.userId, req.user.id), ne(socialScheduledPosts.status, "cancelado"), scheduleScope(req.query.establishmentId),
      gte(socialScheduledPosts.scheduledFor, from), lt(socialScheduledPosts.scheduledFor, to)))
    .orderBy(asc(socialScheduledPosts.scheduledFor)).limit(500);
  res.json({ items: rows.map(scheduleRow) });
});

router.post("/schedule", async (req: any, res) => {
  const v = validateSchedule(req.body);
  if ("error" in v) return res.status(400).json({ message: v.error });
  const { value } = v;
  if (value.establishmentId !== null) {
    const owned = await ownedEstablishments(req.user.id);
    if (!owned.some((e: any) => e.id === value.establishmentId)) return res.status(404).json({ message: "Negócio não encontrado." });
  }
  if (value.imageId !== null) {
    const { rows } = await pool.query("SELECT 1 FROM social_images WHERE id = $1 AND user_id = $2", [value.imageId, req.user.id]);
    if (!rows.length) value.imageId = null; // imagem de outra conta ou apagada: agenda sem imagem
  }
  const [{ n }] = await db.select({ n: count() }).from(socialScheduledPosts)
    .where(and(eq(socialScheduledPosts.userId, req.user.id), eq(socialScheduledPosts.status, "agendado")));
  if (Number(n) >= SCHEDULE_LIMITS.maxPerUser) return res.status(429).json({ message: "Tem demasiadas publicações agendadas. Marque ou cancele algumas antes de agendar mais." });
  const [row] = await db.insert(socialScheduledPosts).values({
    userId: req.user.id, establishmentId: value.establishmentId, platform: value.platform, text: value.text,
    imageId: value.imageId, scheduledFor: value.scheduledFor, lang: requestLang(req.headers),
  }).returning();
  res.status(201).json(scheduleRow(row));
});

// Marcar como publicado («Já publiquei») ou cancelar. Só o dono; um cancelado não volta.
router.patch("/schedule/:id", async (req: any, res) => {
  const id = Number(req.params.id);
  const action = String(req.body?.action || "");
  if (!Number.isInteger(id) || id <= 0 || !["publicado", "cancelado"].includes(action)) return res.status(400).json({ message: "Pedido inválido." });
  const [row] = await db.update(socialScheduledPosts)
    .set({ status: action, publishedAt: action === "publicado" ? new Date() : null, updatedAt: new Date() })
    .where(and(eq(socialScheduledPosts.id, id), eq(socialScheduledPosts.userId, req.user.id), eq(socialScheduledPosts.status, "agendado")))
    .returning();
  if (!row) return res.status(404).json({ message: "Publicação agendada não encontrada." });
  res.json(scheduleRow(row));
});

export default router;
