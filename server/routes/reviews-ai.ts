
import { Router } from "express";
import { eq, and, desc, isNotNull, isNull, ne } from "drizzle-orm";
import { db } from "../db.js";
import { reviews, responses, socialPlatformConnections } from "../../shared/schema.js";
import { requireAuth } from "../auth.js";

const router = Router();

function resolveUserId(req: any): number | null {
  const raw = req.user?.id;
  const maybe = Number(raw);
  if (Number.isFinite(maybe) && maybe > 0) return maybe;
  return null;
}

router.get("/pending", requireAuth, async (req: any, res) => {
  try {
    const userId = resolveUserId(req);
    if (!userId) return res.status(401).json({ message: "Inicie sessão para continuar." });

    // Gate on having at least one real platform connection. We key platform connections
    // by the Clerk external id (from the verified token) so that pending responses
    // never show pre-existing mock data when the user has no platform linked.
    const clerkUserId = String(req.clerkUserId || "").trim();

    if (clerkUserId) {
      const [connected] = await db.select({ id: socialPlatformConnections.id })
        .from(socialPlatformConnections)
        .where(and(
          eq(socialPlatformConnections.userExternalId, clerkUserId),
          eq(socialPlatformConnections.status, "connected"),
        ))
        .limit(1);

      if (!connected) {
        return res.json({ items: [] });
      }
    }

    // Only return responses linked to a real (platform-synced) review. We identify real
    // reviews by the presence of an externalId (Google Business, etc.). This guarantees we
    // never surface draft/mock entries created from the manual "Generate" form, so the
    // UI only shows pending items that came from an actual connected platform.
    const requestedEst = Number(req.query.establishmentId);
    const establishmentFilter = Number.isInteger(requestedEst) && requestedEst > 0 ? requestedEst : null;

    const pendingRows = await db.select({
      responseId: responses.id,
      reviewId: responses.reviewId,
      responseText: responses.responseText,
      tone: responses.tone,
      language: responses.language,
      approvalStatus: responses.approvalStatus,
      isSelected: responses.isSelected,
      isPublished: responses.isPublished,
      createdAt: responses.createdAt,
      customerName: responses.customerName,
      platform: reviews.platform,
      reviewText: reviews.reviewText,
      rating: reviews.rating,
      externalId: reviews.externalId,
      // 08/12/2026: o cliente da agência a que a avaliação pertence, para a abrir no negócio certo.
      establishmentId: reviews.establishmentId,
    }).from(responses)
      .innerJoin(reviews, eq(reviews.id, responses.reviewId))
      .where(and(
        eq(responses.userId, userId),
        eq(responses.isPublished, false),
        isNotNull(reviews.externalId),
        ne(reviews.externalId, ""),
        isNull(reviews.externalResponseText), // já respondida na própria plataforma
        // Agência com um cliente escolhido: só as avaliações desse cliente.
        ...(establishmentFilter ? [eq(reviews.establishmentId, establishmentFilter)] : []),
      ))
      .orderBy(desc(responses.createdAt))
      .limit(100);

    res.json({ items: pendingRows });
  } catch (error) {
    console.error("Pending responses fetch error:", error);
    res.status(500).json({ message: "Não foi possível carregar as respostas pendentes." });
  }
});

export default router;
