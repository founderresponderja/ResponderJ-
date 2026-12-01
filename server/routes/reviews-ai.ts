
import { Router } from "express";
import { mainModel } from "../services/genai-client.js";
import { acceptCost } from "../services/billing-logic.js";
import { eq, and, desc, isNotNull, ne } from "drizzle-orm";
import { db } from "../db.js";
import { reviews, responses, establishments, users, socialPlatformConnections } from "../../shared/schema.js";
import { requireAuth } from "../auth.js";
import { aiResponseService } from "../services/ai-response-service.js";
import { storage } from "../storage.js";
import { GoogleReviewsService } from "../services/google-reviews-service.js";

const router = Router();

function resolveUserId(req: any): number | null {
  const raw = req.user?.id;
  const maybe = Number(raw);
  if (Number.isFinite(maybe) && maybe > 0) return maybe;
  return null;
}

router.post("/generate-responses", requireAuth, async (req: any, res) => {
  try {
    const { reviewText, platform, tone, language, customerName, visitDate, product, location, extraInstructions } = req.body;
    const userId = resolveUserId(req);

    if (!userId) return res.status(401).json({ message: "Inicie sessão para continuar." });
    if (!reviewText?.trim()) return res.status(400).json({ message: "Falta o texto da avaliação." });

    // 1. Check Credits (pre-check, but atomic deduction handles the real check)
    const user = await storage.getUserById(userId);
    if (!user) return res.status(404).json({ message: "Conta não encontrada." });
    // RJ-2.2: igual a /api/generate-response — só gera com saldo; o débito é feito ao aceitar.
    if (Number(user.credits ?? 0) < 1) return res.status(400).json({ message: "Não tem créditos suficientes." });

    // 2. Get Context
    const [establishment] = await db
      .select()
      .from(establishments)
      .where(eq(establishments.userId, userId))
      .limit(1);

    const effectiveTone = tone || establishment?.brandTone || "profissional";
    const seoKeywords = [
      establishment?.name,
      establishment?.type,
      location,
      product,
    ].filter(Boolean) as string[];

    // 3. Generate via Gemini 2.5
    const variations = await aiResponseService.generateReviewResponses({
      userId,
      reviewText,
      platform: platform || 'google_maps',
      tone: effectiveTone,
      language,
      localSeoKeywords: seoKeywords,
      extraInstructions,
      establishmentContext: establishment ? {
        name: establishment.name,
        type: establishment.type || undefined,
        responseGuidelines: establishment.responseGuidelines || undefined,
        location,
      } : undefined,
      dynamicFields: { customerName }
    });

    if (!variations || variations.length === 0) {
      return res.status(500).json({ message: "Não foi possível gerar as respostas. Tente outra vez." });
    }

    // 4. Save Review
    // RJ-4.6: sentimento, língua e temas vêm da mesma chamada que gerou as respostas
    // (antes eram mais 2 chamadas à IA aqui).
    const sentiment = variations[0].sentiment;
    const detectedLanguage = variations[0].language;
    const reviewKeywords = variations[0].reviewKeywords || [];
    const [savedReview] = await db.insert(reviews).values({
      establishmentId: establishment?.id,
      platform: platform || 'google_maps',
      reviewText,
      language: detectedLanguage,
      authorName: customerName,
      reviewDate: new Date(),
      sentiment,
      keywords: reviewKeywords,
    }).returning();

    // 5. Save Responses
    const savedResponses = [];
    for (const v of variations) {
      const [r] = await db.insert(responses).values({
        reviewId: savedReview.id,
        userId: userId,
        variationNumber: v.variationNumber,
        responseText: v.responseText,
        originalResponseText: v.responseText,
        tone: v.tone || effectiveTone,
        language: v.language || detectedLanguage,
        responseType: v.responseType,
        customerName,
        visitDate,
        product,
        location,
        creditsUsed: 1,
        aiModel: mainModel(),
        approvalStatus: "pending",
        isSelected: false,
        isPublished: false,
        learningMeta: {
          sentiment: v.sentiment || sentiment,
          seoKeywords: v.seoKeywords || seoKeywords,
          reviewKeywords,
        },
      }).returning();
      savedResponses.push(r);
    }

    // 6. RJ-2.2: um só modelo de débito em toda a aplicação — gerar não gasta créditos;
    // o crédito é descontado quando a resposta é aceite (POST /api/responses/:id/accept),
    // que também regista o movimento. Antes este fluxo descontava ao gerar e registava o
    // movimento mesmo quando o débito falhava (o resultado era um objeto, sempre "verdadeiro").

    // Get fresh user data for UI update
    const updatedUser = await storage.getUserById(userId);

    res.json({
      success: true,
      reviewId: savedReview.id,
      responses: variations,
      sentiment,
      detectedLanguage,
      keywords: reviewKeywords,
      creditsRemaining: updatedUser?.credits || 0
    });

  } catch (error) {
    console.error("AI Generation Error:", error);
    res.status(500).json({ message: "Ocorreu um erro. Tente outra vez." });
  }
});

// Reuse existing GET endpoints...
router.get("/history", requireAuth, async (req: any, res) => {
    try {
        const userId = resolveUserId(req);
        if (!userId) return res.status(401).json({ message: "Inicie sessão para continuar." });
        const limit = 20;
        
        const data = await db.select().from(responses)
            .where(eq(responses.userId, userId))
            .orderBy(desc(responses.createdAt))
            .limit(limit);
            
        res.json({ responses: data });
    } catch (e) {
        res.status(500).json({message: "Não foi possível carregar o histórico."});
    }
});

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
    }).from(responses)
      .innerJoin(reviews, eq(reviews.id, responses.reviewId))
      .where(and(
        eq(responses.userId, userId),
        eq(responses.isPublished, false),
        isNotNull(reviews.externalId),
        ne(reviews.externalId, ""),
      ))
      .orderBy(desc(responses.createdAt))
      .limit(100);

    res.json({ items: pendingRows });
  } catch (error) {
    console.error("Pending responses fetch error:", error);
    res.status(500).json({ message: "Não foi possível carregar as respostas pendentes." });
  }
});

router.patch("/responses/:id/edit", requireAuth, async (req: any, res) => {
  try {
    const userId = resolveUserId(req);
    if (!userId) return res.status(401).json({ message: "Inicie sessão para continuar." });
    const responseId = Number(req.params.id);
    const editedText = String(req.body?.responseText || "").trim();
    if (!editedText) return res.status(400).json({ message: "Falta o texto da resposta." });

    const [existing] = await db.select().from(responses)
      .where(and(eq(responses.id, responseId), eq(responses.userId, userId)))
      .limit(1);
    if (!existing) return res.status(404).json({ message: "Resposta não encontrada." });

    const [parentReview] = await db.select().from(reviews)
      .where(eq(reviews.id, existing.reviewId as number))
      .limit(1);

    const updated = await storage.updateAiResponse(responseId, {
      responseText: editedText,
      approvalStatus: "edited",
      editCount: (existing.editCount || 0) + 1,
      learningMeta: {
        ...(existing.learningMeta as Record<string, any> || {}),
        editedAt: new Date().toISOString(),
      },
    });

    await aiResponseService.recordEditLearning({
      userId,
      language: existing.language || parentReview?.language || "pt",
      tone: existing.tone || "profissional",
      sentiment: ((parentReview?.sentiment as any) || "neutral"),
      originalText: existing.originalResponseText || existing.responseText,
      editedText,
    });

    res.json({ success: true, response: updated });
  } catch (error) {
    console.error("Edit response error:", error);
    res.status(500).json({ message: "Não foi possível guardar a resposta." });
  }
});

router.post("/responses/:id/approve", requireAuth, async (req: any, res) => {
  try {
    const userId = resolveUserId(req);
    if (!userId) return res.status(401).json({ message: "Inicie sessão para continuar." });
    const responseId = Number(req.params.id);
    const [existing] = await db.select().from(responses)
      .where(and(eq(responses.id, responseId), eq(responses.userId, userId)))
      .limit(1);
    if (!existing) return res.status(404).json({ message: "Resposta não encontrada." });

    // RJ-6.3: aprovar é aceitar, e aceitar custa um crédito (antes aprovava e deixava publicar
    // sem cobrar). Se já foi cobrada, só marca como escolhida.
    if (existing.approvedAt) {
      const updated = await storage.updateAiResponse(responseId, { isSelected: true });
      return res.json({ success: true, response: updated });
    }
    const result = await storage.acceptResponseAndCharge({
      responseId,
      userId,
      cost: acceptCost(existing.creditsUsed),
      update: {
        isSelected: true,
        approvalStatus: existing.editCount && existing.editCount > 0 ? "edited" : "approved",
        approvedAt: new Date(),
      },
      description: `Resposta aceite (${existing.responseType || "unknown"})`,
    });
    if (!result.ok) {
      if (result.reason === "insufficient_credits") {
        return res.status(400).json({ message: "Não tem créditos suficientes.", creditsRemaining: result.creditsRemaining });
      }
      return res.status(409).json({ message: "Esta resposta já não pode ser aprovada." });
    }
    res.json({ success: true, response: result.response, creditsRemaining: result.creditsRemaining });
  } catch (error) {
    console.error("Approve response error:", error);
    res.status(500).json({ message: "Não foi possível aprovar a resposta." });
  }
});

router.post("/responses/:id/publish", requireAuth, async (req: any, res) => {
  try {
    const userId = resolveUserId(req);
    if (!userId) return res.status(401).json({ message: "Inicie sessão para continuar." });
    const responseId = Number(req.params.id);
    const [existing] = await db.select().from(responses)
      .where(and(eq(responses.id, responseId), eq(responses.userId, userId)))
      .limit(1);
    if (!existing) return res.status(404).json({ message: "Resposta não encontrada." });
    if (!existing.isSelected) return res.status(400).json({ message: "Aprove a resposta antes de a publicar." });

    const [parentReview] = await db.select().from(reviews)
      .where(eq(reviews.id, existing.reviewId as number))
      .limit(1);
    if (!parentReview) return res.status(404).json({ message: "Avaliação não encontrada." });

    let publishMeta: Record<string, any> = { mode: "internal" };
    if (parentReview.platform === "google" && parentReview.externalId) {
      try {
        await GoogleReviewsService.replyToReview(
          String(userId),
          String(parentReview.externalId),
          existing.responseText,
          parentReview.establishmentId ?? null,
        );
        publishMeta = { mode: "google_api", publishedExternally: true };
      } catch (error: any) {
        return res.status(502).json({
          message: "Não foi possível publicar no Google. Volte a ligar o Google em Plataformas e tente outra vez.",
          detail: error?.message || "google_publish_failed",
        });
      }
    }

    const updated = await storage.updateAiResponse(responseId, {
      isPublished: true,
      publishedAt: new Date(),
      learningMeta: {
        ...(existing.learningMeta as Record<string, any> || {}),
        publishMeta,
      },
    });

    res.json({ success: true, response: updated });
  } catch (error) {
    console.error("Publish response error:", error);
    res.status(500).json({ message: "Não foi possível publicar a resposta." });
  }
});

export default router;
