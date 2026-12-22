
import type { Express } from "express";
import { requireAuth, requireFeature } from "../auth.js";
import { storage } from "../storage.js";
import { db } from "../db.js";
import { and, desc, eq, inArray } from "drizzle-orm";
import { establishments, responses, reviews } from "../../shared/schema.js";

export function registerAnalyticsRoutes(app: any) {
  const resolveUserId = (req: any) => {
    const raw = req.user?.id || req.user?.claims?.sub;
    const userId = Number(raw);
    return Number.isFinite(userId) ? userId : null;
  };

  // Dashboard analytics
  app.get("/api/analytics/dashboard", requireAuth, async (req: any, res: any) => {
    try {
      const userId = resolveUserId(req);

      if (!userId) {
        return res.status(401).json({ error: "Utilizador não autenticado" });
      }
      const userResponses = await db.select().from(responses)
        .where(eq(responses.userId, userId))
        .orderBy(desc(responses.createdAt))
        .limit(1000);

      const userEstablishments = await db.select({ id: establishments.id })
        .from(establishments)
        .where(eq(establishments.userId, userId));
      const establishmentIds = userEstablishments.map((item) => item.id);

      const userReviews = establishmentIds.length > 0
        // RJ-16.2: as estatísticas são de avaliações (comentários das redes não têm estrelas).
        ? await db.select().from(reviews).where(and(inArray(reviews.establishmentId, establishmentIds), eq(reviews.kind, "avaliacao")))
        : [];

      const totalResponses = userResponses.length;
      const totalReviewsReceived = userReviews.length;
      const pendingApprovals = userResponses.filter((item) => item.approvalStatus === "pending").length;
      // Taxa de resposta: avaliações com resposta / avaliações recebidas. Antes contava todas as respostas
      // (também a comentários e as do gerador avulso) e podia passar de 100 % (revisão do #192).
      const reviewIds = new Set(userReviews.map((r) => r.id));
      const answered = new Set(userResponses.filter((r) => r.reviewId != null && reviewIds.has(r.reviewId)).map((r) => r.reviewId));
      for (const r of userReviews) if (r.externalResponseText) answered.add(r.id); // respondidas na própria plataforma
      const responseRate = totalReviewsReceived > 0 ? Math.min(100, (answered.size / totalReviewsReceived) * 100) : 0;

      const ratingByPlatform: Record<string, { sum: number; count: number }> = {};
      for (const reviewItem of userReviews) {
        const platform = String(reviewItem.platform || "unknown");
        if (!ratingByPlatform[platform]) ratingByPlatform[platform] = { sum: 0, count: 0 };
        ratingByPlatform[platform].sum += Number(reviewItem.rating || 0);
        ratingByPlatform[platform].count += reviewItem.rating ? 1 : 0;
      }

      const averageRatingByPlatform = Object.fromEntries(
        Object.entries(ratingByPlatform).map(([platform, data]) => [
          platform,
          data.count > 0 ? Number((data.sum / data.count).toFixed(2)) : 0,
        ]),
      );

      const user = await storage.getUser(userId);

      res.json({
        totalReviewsReceived,
        totalResponsesGenerated: totalResponses,
        responseRate: Number(responseRate.toFixed(2)),
        averageRatingByPlatform,
        pendingApprovals,
        creditsRemaining: user?.credits || 0,
      });
    } catch (error: any) {
      console.error("Erro ao obter analytics:", error);
      res.status(500).json({ error: error.message });
    }
  });
}
