
import { Router } from "express";
import crypto from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { MANUAL_PLATFORMS, publishModeFor } from "../../shared/publish-modes.js";
import { db } from "../db.js";
import { establishments, responses, reviews, socialPlatformConnections } from "../../shared/schema.js";
import { requireAuth } from "../auth.js";
import { GoogleReviewsService } from "../services/google-reviews-service.js";
import { FacebookReviewsService } from "../services/facebook-reviews-service.js";
import { googleOwnerReply, sameReply } from "../services/google-reviews-logic.js";
import { sentimentFromRating } from "../../shared/sentiment.js";

const router = Router();

/** Avaliação guardada antes de 22/12/2026, sem o nome completo: a sincronização seguinte (diária ou à mão) acrescenta-o. */
const NEEDS_GOOGLE_SYNC = { message: "Falta atualizar esta avaliação. Em Plataformas, carregue em «Sincronizar Google» e tente outra vez." };

function resolveUserId(req: any): number | null {
  const raw = req.user?.id;
  const maybe = Number(raw);
  if (Number.isFinite(maybe) && maybe > 0) return maybe;
  return null;
}

async function getGoogleConnectionExternalId(establishmentId: number): Promise<string | null> {
  const [conn] = await db
    .select({ userExternalId: socialPlatformConnections.userExternalId })
    .from(socialPlatformConnections)
    .where(and(
      eq(socialPlatformConnections.establishmentId, establishmentId),
      eq(socialPlatformConnections.platform, "google"),
      eq(socialPlatformConnections.status, "connected"),
    ))
    .limit(1);
  return conn?.userExternalId ?? null;
}

async function getFacebookConnection(establishmentId: number): Promise<{ pageToken: string } | null> {
  const [conn] = await db
    .select()
    .from(socialPlatformConnections)
    .where(and(
      eq(socialPlatformConnections.establishmentId, establishmentId),
      eq(socialPlatformConnections.platform, "facebook"),
      eq(socialPlatformConnections.status, "connected"),
    ))
    .limit(1);
  if (!conn?.accessToken) return null;
  const { decryptSensitiveData } = await import("../encryption.js");
  return { pageToken: await decryptSensitiveData(conn.accessToken) };
}

/** Fica com a vez de publicar esta resposta. A reserva caduca ao fim de 2 minutos, para o caso de o pedido morrer a meio. */
async function reservePublish(responseId: number): Promise<boolean> {
  const { rows } = await db.execute(sql`
    UPDATE responses SET learning_meta = coalesce(learning_meta, '{}'::jsonb) || jsonb_build_object('publishingAt', now())
     WHERE id = ${responseId} AND coalesce(is_published, false) = false
       AND coalesce((learning_meta->>'publishingAt')::timestamptz < now() - interval '2 minutes', true)
    RETURNING id`);
  return rows.length > 0;
}
const releasePublish = (responseId: number) =>
  db.execute(sql`UPDATE responses SET learning_meta = learning_meta - 'publishingAt' WHERE id = ${responseId}`);

type PlatformResult = { ok: true; meta: Record<string, string> } | { ok: false; status: number; body: Record<string, unknown> };
const refused = (status: number, message: string, error?: string): PlatformResult => ({ ok: false, status, body: error ? { ok: false, error, message } : { message } });

/** Envia a resposta para a plataforma da avaliação. `meta`: o que é preciso guardar para a poder retirar. */
async function sendToPlatform(review: typeof reviews.$inferSelect, text: string, establishmentId: number): Promise<PlatformResult> {
  const externalId = String(review.externalId);
  // RJ-4.7: Facebook responde com um comentário da página na recomendação.
  // RJ-16.2: comentário do Instagram — resposta da conta (POST /{comment-id}/replies), pela ligação do Facebook.
  if (review.platform === "facebook" || review.platform === "instagram") {
    const fb = await getFacebookConnection(establishmentId);
    if (!fb) return refused(409, "O Facebook não está ligado a este negócio.");
    try {
      return { ok: true, meta: review.platform === "facebook"
        ? { facebookCommentId: await FacebookReviewsService.reply(externalId, fb.pageToken, text) }
        : { instagramReplyId: await FacebookReviewsService.replyInstagram(externalId, fb.pageToken, text) } };
    } catch (error: any) {
      console.error("[inbox] plataforma falhou:", error?.message);
      return review.platform === "facebook"
        ? refused(502, "Não foi possível publicar no Facebook. Tente outra vez.", "facebook_api_failed")
        : refused(502, "Não foi possível publicar no Instagram. Tente outra vez.", "instagram_api_failed");
    }
  }
  if (review.platform !== "google") {
    return refused(400, "Esta plataforma ainda não permite publicar daqui. Copie a resposta e publique na própria plataforma.");
  }

  const userExternalId = await getGoogleConnectionExternalId(establishmentId);
  if (!userExternalId) return refused(409, "O Google não está ligado a este negócio.");
  if (!review.externalName) return refused(409, NEEDS_GOOGLE_SYNC.message);
  try {
    // Publicar substitui a resposta que lá estiver: se o dono já respondeu no próprio Google, não a apagar.
    const current = await GoogleReviewsService.fetchReview(userExternalId, review.externalName, establishmentId);
    if (!current) return refused(404, "Esta avaliação já não existe no Google. O cliente pode tê-la apagado.");
    const reply = googleOwnerReply(current);
    if (reply && !sameReply(reply.text, text)) {
      await db.update(reviews).set({ externalResponseText: reply.text, externalResponseAt: reply.at }).where(eq(reviews.id, review.id));
      return refused(409, "Esta avaliação já tem uma resposta no Google, que passa a aparecer aqui. Para a substituir, apague-a primeiro no Google.");
    }
    if (!reply && sameReply(current.reviewReply?.comment, text)) {
      return refused(409, "O Google recusou esta resposta por causa das regras dele (contactos, links ou linguagem ofensiva). Responda diretamente no Google, com outro texto.");
    }
    if (!reply) await GoogleReviewsService.replyToReview(userExternalId, review.externalName, text, establishmentId);
  } catch (error: any) {
    console.error("[inbox] plataforma falhou:", error?.message);
    return refused(502, "Não foi possível publicar no Google. Tente outra vez.", "google_api_failed");
  }
  return { ok: true, meta: {} };
}

// GET /api/inbox
router.get("/", requireAuth, async (req: any, res) => {
  try {
    const userId = resolveUserId(req);
    if (!userId) return res.status(401).json({ message: "Inicie sessão para continuar." });

    // RJ-4.7: antes só se lia o primeiro estabelecimento (limit 1); contas com vários
    // (Pro, Agência) nunca viam as reviews dos restantes. Agora: todos os estabelecimentos
    // do utilizador, ou só um se vier ?establishmentId= (e for dele).
    const owned = await db
      .select({ id: establishments.id })
      .from(establishments)
      .where(eq(establishments.userId, userId));
    const requested = req.query.establishmentId ? Number(req.query.establishmentId) : null;
    if (requested !== null && !owned.some((e) => e.id === requested)) {
      return res.status(403).json({ message: "Negócio não encontrado." });
    }
    const estIds = requested !== null ? [requested] : owned.map((e) => e.id);
    if (estIds.length === 0) return res.json({ items: [], page: 1, pageSize: 25, total: 0 });
    const statusFilter = (req.query.status as string | undefined) ?? "";
    const platformFilter = (req.query.platform as string | undefined) ?? "";
    const ratingFilter = req.query.rating ? Number(req.query.rating) : 0;
    const page = Math.max(1, Number(req.query.page || 1));
    const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize || 25)));
    const offset = (page - 1) * pageSize;

    const platformCond = platformFilter ? sql`AND r.platform = ${platformFilter}` : sql``;
    // RJ-16.2: filtro «Tipo» (avaliacao | comentario).
    const kindFilter = req.query.kind === "avaliacao" || req.query.kind === "comentario" ? String(req.query.kind) : "";
    const kindCond = kindFilter ? sql`AND r.kind = ${kindFilter}` : sql``;
    const ratingCond = ratingFilter ? sql`AND r.rating = ${ratingFilter}` : sql``;
    // 08/12/2026: «Abrir na Caixa de entrada» (Plataformas) pede uma só avaliação, esteja em que página estiver.
    const reviewIdFilter = Number(req.query.reviewId);
    const reviewCond = Number.isInteger(reviewIdFilter) && reviewIdFilter > 0 ? sql`AND r.id = ${reviewIdFilter}` : sql``;
    const statusCond =
      statusFilter === "responded"
        ? sql`AND (resp.is_published = true OR r.external_response_text IS NOT NULL)`
        : statusFilter === "pending"
          ? sql`AND (COALESCE(resp.is_published, false) = false AND r.external_response_text IS NULL)`
          : sql``;

    const lateralJoin = sql`
      LEFT JOIN LATERAL (
        SELECT id, response_text, is_published, published_at, approval_status, tone, language, attempts_count
        FROM responses
        WHERE review_id = r.id
        ORDER BY created_at DESC, id DESC
        LIMIT 1
      ) resp ON true`;

    const whereCond = sql`
      WHERE r.establishment_id IN (${sql.join(estIds.map((id) => sql`${id}`), sql`, `)})
      ${platformCond}
      ${kindCond}
      ${ratingCond}
      ${statusCond}
      ${reviewCond}`;

    // Só o filtro por estado precisa da resposta para escolher as avaliações. Sem ele, escolhe-se primeiro a página e só
    // depois se vai buscar a resposta de cada uma: com 5 000 avaliações eram 10 000 procuras por cada abertura do ecrã.
    const byStatus = statusFilter === "responded" || statusFilter === "pending";
    const pageOf = sql`ORDER BY r.review_date DESC NULLS LAST, r.id DESC LIMIT ${pageSize} OFFSET ${offset}`;
    const source = byStatus
      ? sql`FROM reviews r ${lateralJoin} ${whereCond} ${pageOf}`
      : sql`FROM (SELECT * FROM reviews r ${whereCond} ${pageOf}) r ${lateralJoin} ORDER BY r.review_date DESC NULLS LAST, r.id DESC`;

    const { rows } = await db.execute(sql`
      SELECT
        r.id, r.platform, r.external_id, r.author_name, r.rating,
        r.review_text, r.language, r.sentiment, r.keywords, r.review_date,
        r.external_response_text, r.external_response_at, r.created_at,
        r.kind, r.post_context,
        resp.id              AS response_id,
        resp.response_text   AS response_text,
        resp.is_published    AS is_published,
        resp.published_at    AS published_at,
        resp.approval_status AS approval_status,
        resp.attempts_count  AS attempts_count,
        resp.tone            AS response_tone,
        resp.language        AS response_language,
        r.establishment_id   AS establishment_id,
        (SELECT name FROM establishments e WHERE e.id = r.establishment_id) AS establishment_name
      ${source}`);

    const { rows: countRows } = await db.execute(sql`
      SELECT COUNT(*)::int AS total
      FROM reviews r
      ${byStatus ? lateralJoin : sql``}
      ${whereCond}`);

    res.json({
      items: rows,
      page,
      pageSize,
      total: Number((countRows[0] as any)?.total ?? 0),
    });
  } catch (error) {
    console.error("Inbox fetch error:", error);
    res.status(500).json({ message: "Não foi possível carregar a caixa de entrada." });
  }
});

// POST /api/inbox/manual — registar review manualmente (sem sync)
router.post("/manual", requireAuth, async (req: any, res) => {
  try {
    const userId = resolveUserId(req);
    if (!userId) return res.status(401).json({ message: "Inicie sessão para continuar." });

    const {
      platform,
      authorName,
      rating,
      reviewText,
      reviewDate,
      externalResponseText,
      externalResponseAt,
      establishmentId: requestedEstablishmentId,
    } = req.body ?? {};

    if (!platform || typeof platform !== "string" || !(MANUAL_PLATFORMS as readonly string[]).includes(platform)) {
      return res.status(400).json({ message: "Plataforma inválida." });
    }

    if (!reviewText || typeof reviewText !== "string" || !reviewText.trim()) {
      return res.status(400).json({ message: "Falta o texto da avaliação." });
    }
    if (reviewText.length > 5000) {
      return res.status(400).json({ message: "O texto da avaliação tem mais de 5000 caracteres." });
    }

    const ratingNum = Number(rating);
    if (!Number.isInteger(ratingNum) || ratingNum < 1 || ratingNum > 5) {
      return res.status(400).json({ message: "A classificação tem de ser de 1 a 5 estrelas." });
    }

    // External response: ambos os campos andam juntos
    const hasExternalReply =
      typeof externalResponseText === "string" && externalResponseText.trim().length > 0;
    if (hasExternalReply && externalResponseText.length > 5000) {
      return res.status(400).json({ message: "O texto da resposta tem mais de 5000 caracteres." });
    }

    // RJ-5.8: o negócio escolhido (tem de ser do utilizador); sem escolha, o primeiro.
    const requestedId = Number(requestedEstablishmentId) || null;
    const [establishment] = await db
      .select({ id: establishments.id })
      .from(establishments)
      .where(requestedId
        ? and(eq(establishments.userId, userId), eq(establishments.id, requestedId))
        : eq(establishments.userId, userId))
      .orderBy(establishments.id)
      .limit(1);
    if (!establishment) {
      return res.status(404).json({ message: "Negócio não encontrado." });
    }

    // Datas: aceitar ISO string OU "YYYY-MM-DD"; se for só data, fixar meio-dia local
    const parseDateInput = (raw: unknown): Date | null => {
      if (typeof raw !== "string" || !raw.trim()) return null;
      // YYYY-MM-DD → meio-dia local (evita drift de fuso para dia anterior)
      if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
        return new Date(raw + "T12:00:00");
      }
      const d = new Date(raw);
      return Number.isNaN(d.getTime()) ? null : d;
    };

    const now = new Date();
    const reviewDateParsed = reviewDate ? parseDateInput(reviewDate) : now;
    if (reviewDate && !reviewDateParsed) {
      return res.status(400).json({ message: "A data da avaliação é inválida." });
    }

    const externalResponseAtParsed = hasExternalReply
      ? (externalResponseAt ? parseDateInput(externalResponseAt) : now)
      : null;
    if (hasExternalReply && externalResponseAt && !externalResponseAtParsed) {
      return res.status(400).json({ message: "A data da resposta é inválida." });
    }

    const externalId = `manual:${crypto.randomUUID()}`;

    const [created] = await db
      .insert(reviews)
      .values({
        establishmentId: establishment.id,
        platform,
        externalId,
        authorName: typeof authorName === "string" && authorName.trim() ? authorName.trim() : null,
        rating: ratingNum,
        sentiment: sentimentFromRating(ratingNum),
        reviewText: reviewText.trim(),
        reviewDate: reviewDateParsed,
        externalResponseText: hasExternalReply ? externalResponseText.trim() : null,
        externalResponseAt: externalResponseAtParsed,
      })
      .returning();

    res.json({ ok: true, review: created });
  } catch (error: any) {
    console.error("Inbox manual create error:", error);
    res.status(500).json({ message: "Não foi possível adicionar a avaliação." });
  }
});

// POST /api/inbox/:reviewId/publish
router.post("/:reviewId/publish", requireAuth, async (req: any, res) => {
  try {
    const userId = resolveUserId(req);
    if (!userId) return res.status(401).json({ message: "Inicie sessão para continuar." });

    const reviewId = Number(req.params.reviewId);
    const responseId = Number(req.body?.responseId);
    if (!reviewId || !responseId) {
      return res.status(400).json({ message: "Pedido inválido." });
    }

    // A review tem de pertencer a um dos estabelecimentos do utilizador (antes só se via o primeiro).
    const [owned] = await db
      .select({ review: reviews, establishmentId: establishments.id })
      .from(reviews)
      .innerJoin(establishments, eq(reviews.establishmentId, establishments.id))
      .where(and(eq(reviews.id, reviewId), eq(establishments.userId, userId)))
      .limit(1);
    if (!owned) return res.status(404).json({ message: "Avaliação não encontrada." });
    const review = owned.review;
    const establishment = { id: owned.establishmentId };

    const [response] = await db
      .select()
      .from(responses)
      .where(and(
        eq(responses.id, responseId),
        eq(responses.reviewId, reviewId),
        eq(responses.userId, userId),
      ))
      .limit(1);
    if (!response) return res.status(404).json({ message: "Resposta não encontrada." });
    // RJ-6.3: só se publica uma resposta aceite (e cobrada). "edited" sozinho também quer dizer
    // "editada mas ainda não aceite", e assim publicava-se sem gastar crédito.
    if ((response.approvalStatus !== "approved" && response.approvalStatus !== "edited") || !response.approvedAt) {
      return res.status(400).json({ message: "A resposta ainda não foi aprovada." });
    }
    if (response.isPublished) {
      return res.status(409).json({ message: "A resposta já foi publicada." });
    }

    // RJ-4.7: TripAdvisor, Booking e reviews adicionadas à mão — a pessoa cola a resposta na
    // plataforma e aqui só se regista que ficou publicada.
    if (publishModeFor(review.platform, review.externalId) === "assisted") {
      if (req.body?.manual !== true) {
        return res.status(400).json({ message: "Esta plataforma não permite publicar daqui. Copie a resposta, publique-a na plataforma e marque como publicada." });
      }
      const publishedAt = new Date();
      await db.update(responses).set({
        isPublished: true,
        publishedAt,
        learningMeta: { ...((response.learningMeta as any) || {}), publishedManually: true },
      }).where(eq(responses.id, responseId));
      return res.json({ ok: true, publishedAt, manual: true });
    }
    if (!review.externalId) {
      return res.status(400).json({ message: "Esta avaliação foi adicionada à mão: publique a resposta na própria plataforma." });
    }

    // Reserva a resposta antes de falar com a plataforma: dois pedidos ao mesmo tempo (dois separadores, ou sair da
    // página a meio) criavam dois comentários iguais no Facebook e só o segundo se conseguia retirar.
    if (!(await reservePublish(responseId))) return res.status(409).json({ message: "Esta resposta já está a ser publicada." });
    let sent: PlatformResult;
    try {
      sent = await sendToPlatform(review, response.responseText, establishment.id);
    } catch (error) {
      await releasePublish(responseId);
      throw error;
    }
    if (sent.ok === false) {
      await releasePublish(responseId);
      return res.status(sent.status).json(sent.body);
    }
    const publishedAt = new Date();
    await db.update(responses).set({
      isPublished: true,
      publishedAt,
      learningMeta: { ...((response.learningMeta as any) || {}), ...sent.meta },
    }).where(eq(responses.id, responseId));

    res.json({ ok: true, publishedAt });
  } catch (error) {
    console.error("Inbox publish error:", error);
    res.status(500).json({ message: "Não foi possível publicar a resposta." });
  }
});

// POST /api/inbox/:reviewId/unpublish
router.post("/:reviewId/unpublish", requireAuth, async (req: any, res) => {
  try {
    const userId = resolveUserId(req);
    if (!userId) return res.status(401).json({ message: "Inicie sessão para continuar." });

    const reviewId = Number(req.params.reviewId);
    const responseId = Number(req.body?.responseId);
    if (!reviewId || !responseId) {
      return res.status(400).json({ message: "Pedido inválido." });
    }

    // A review tem de pertencer a um dos estabelecimentos do utilizador (antes só se via o primeiro).
    const [owned] = await db
      .select({ review: reviews, establishmentId: establishments.id })
      .from(reviews)
      .innerJoin(establishments, eq(reviews.establishmentId, establishments.id))
      .where(and(eq(reviews.id, reviewId), eq(establishments.userId, userId)))
      .limit(1);
    if (!owned) return res.status(404).json({ message: "Avaliação não encontrada." });
    const review = owned.review;
    const establishment = { id: owned.establishmentId };

    if (!review.externalId) {
      return res.status(400).json({ message: "Esta avaliação foi adicionada à mão: retire a resposta na própria plataforma." });
    }

    const [response] = await db
      .select()
      .from(responses)
      .where(and(
        eq(responses.id, responseId),
        eq(responses.reviewId, reviewId),
        eq(responses.userId, userId),
      ))
      .limit(1);
    if (!response) return res.status(404).json({ message: "Resposta não encontrada." });
    if (!response.isPublished) {
      return res.status(409).json({ message: "A resposta não está publicada." });
    }

    // RJ-4.7: publicada à mão — só se desfaz a marcação (a resposta na plataforma é apagada lá).
    if ((response.learningMeta as any)?.publishedManually) {
      await db.update(responses).set({ isPublished: false, publishedAt: null }).where(eq(responses.id, responseId));
      return res.json({ ok: true, manual: true });
    }

    if (review.platform === "facebook") {
      const fb = await getFacebookConnection(establishment.id);
      const commentId = (response.learningMeta as any)?.facebookCommentId;
      if (!fb || !commentId) return res.status(409).json({ message: "Não foi possível encontrar a resposta publicada no Facebook." });
      try {
        await FacebookReviewsService.deleteReply(commentId, fb.pageToken);
      } catch (error: any) {
        console.error("[inbox] plataforma falhou:", error?.message);
        return res.status(502).json({ ok: false, error: "facebook_api_failed", message: "Não foi possível retirar a resposta do Facebook. Tente outra vez." });
      }
      await db.update(responses).set({ isPublished: false, publishedAt: null }).where(eq(responses.id, responseId));
      return res.json({ ok: true });
    }
    if (review.platform === "instagram") {
      const fb = await getFacebookConnection(establishment.id);
      const replyId = (response.learningMeta as any)?.instagramReplyId;
      if (!fb || !replyId) return res.status(409).json({ message: "Não foi possível encontrar a resposta publicada no Instagram." });
      try {
        await FacebookReviewsService.deleteReply(replyId, fb.pageToken);
      } catch (error: any) {
        console.error("[inbox] plataforma falhou:", error?.message);
        return res.status(502).json({ ok: false, error: "instagram_api_failed", message: "Não foi possível retirar a resposta do Instagram. Tente outra vez." });
      }
      await db.update(responses).set({ isPublished: false, publishedAt: null }).where(eq(responses.id, responseId));
      return res.json({ ok: true });
    }
    if (review.platform !== "google") {
      return res.status(400).json({ message: "Esta plataforma não permite cancelar a publicação daqui." });
    }

    const userExternalId = await getGoogleConnectionExternalId(establishment.id);
    if (!userExternalId) {
      return res.status(409).json({
        message: "O Google não está ligado a este negócio.",
      });
    }
    if (!review.externalName) return res.status(409).json(NEEDS_GOOGLE_SYNC);

    try {
      const reply = googleOwnerReply(await GoogleReviewsService.fetchReview(userExternalId, review.externalName, establishment.id));
      // O dono mudou-a no próprio Google: retirar apagava a versão dele sem aviso.
      if (reply && !sameReply(reply.text, response.responseText)) {
        await db.update(responses).set({ isPublished: false, publishedAt: null }).where(eq(responses.id, responseId));
        await db.update(reviews).set({ externalResponseText: reply.text, externalResponseAt: reply.at }).where(eq(reviews.id, reviewId));
        return res.status(409).json({ message: "Esta resposta foi alterada no Google, e a versão de lá passa a aparecer aqui. Para a retirar, apague-a no Google." });
      }
      if (reply) await GoogleReviewsService.deleteReply(userExternalId, review.externalName, establishment.id);
    } catch (error: any) {
      console.error("[inbox] plataforma falhou:", error?.message);
      return res.status(502).json({
        ok: false,
        error: "google_api_failed", message: "Não foi possível retirar a resposta do Google. Tente outra vez.",
      });
    }

    await db
      .update(responses)
      .set({ isPublished: false, publishedAt: null })
      .where(eq(responses.id, responseId));

    return res.json({ ok: true });
  } catch (error) {
    console.error("Inbox unpublish error:", error);
    res.status(500).json({ message: "Não foi possível retirar a resposta." });
  }
});

export default router;
