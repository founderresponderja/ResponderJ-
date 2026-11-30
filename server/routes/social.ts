// Módulo Social dentro do Responder Já (vindo da app Amplia-Social). Tudo com a sessão normal.
//   GET  /api/social/usage      -> gerações usadas e limite do mês
//   POST /api/social/generate   -> textos para as 5 redes a partir de uma ideia (1 geração)
//   POST /api/social/translate  -> traduz um texto (não conta)
//   POST /api/social/image      -> imagem para um post (1 geração)
//   GET  /api/social/history    -> últimos rascunhos gerados
// A chave da IA fica no servidor (Agent Platform, pós-pago); o browser nunca a envia.

import { Router } from "express";
import { and, count, desc, eq, gte } from "drizzle-orm";
import { GoogleGenAI } from "@google/genai";
import { db } from "../db.js";
import { socialGenerations } from "../../shared/schema.js";
import { requireAuth } from "../auth.js";
import { generateRateLimit } from "../middleware/security.js";
import { genAIConfig, mainModel, requireGenAI, thinkingConfigFor } from "../services/genai-client.js";
import {
  DEFAULT_IMAGE_MODEL, DRAFTS_SYSTEM_INSTRUCTION, buildDraftsPrompt, buildImagePrompt, buildTranslatePrompt,
  checkSocialQuota, draftsResponseSchema, monthStartUtc, parseDraftsResponse, socialMonthlyLimit,
  validateGenerateInput, validateImageInput, validateTranslateInput,
} from "../services/social-logic.js";

const router = Router();
router.use(requireAuth, generateRateLimit);

/** Tempo máximo de espera pela IA (a função da Vercel tem 300 s; o utilizador não espera tanto). */
const AI_TIMEOUT_MS = 60_000;
const withTimeout = <T,>(p: Promise<T>, ms = AI_TIMEOUT_MS): Promise<T> =>
  Promise.race([p, new Promise<T>((_, reject) => setTimeout(() => reject(new Error("timeout")), ms))]);

async function usage(userId: number) {
  const since = monthStartUtc();
  const minuteAgo = new Date(Date.now() - 60_000);
  const [month] = await db.select({ n: count() }).from(socialGenerations)
    .where(and(eq(socialGenerations.userId, userId), gte(socialGenerations.createdAt, since)));
  const [minute] = await db.select({ n: count() }).from(socialGenerations)
    .where(and(eq(socialGenerations.userId, userId), gte(socialGenerations.createdAt, minuteAgo)));
  return { usedThisMonth: Number(month?.n || 0), usedLastMinute: Number(minute?.n || 0), periodStart: since };
}

async function guard(req: any, res: any): Promise<{ limit: number } | null> {
  const limit = socialMonthlyLimit(req.user);
  const u = await usage(req.user.id);
  const check = checkSocialQuota({ limit, ...u });
  if (!check.allowed) {
    res.status(429).json(check.reason === "burst"
      ? { message: "Demasiados pedidos seguidos. Aguarde um minuto.", code: "social_burst" }
      : { message: "Chegou ao limite de gerações do seu plano este mês.", code: "social_monthly_limit", limit });
    return null;
  }
  return { limit };
}

const aiError = (res: any, where: string, error: any) => {
  const timeout = error?.message === "timeout";
  console.error(`[social] ${where} falhou:`, error?.message || error);
  return res.status(timeout ? 504 : 502).json({
    message: timeout ? "A IA demorou demasiado. Tente outra vez." : "Não foi possível gerar agora. Tente outra vez.",
    code: timeout ? "ai_timeout" : "ai_error",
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
  });
});

router.post("/generate", async (req: any, res) => {
  const input = validateGenerateInput(req.body);
  if (input.ok === false) return res.status(400).json({ message: input.error });
  if (!(await guard(req, res))) return;
  try {
    const model = mainModel();
    const response = await withTimeout(requireGenAI().models.generateContent({
      model,
      contents: buildDraftsPrompt(input.value),
      config: {
        systemInstruction: DRAFTS_SYSTEM_INSTRUCTION,
        responseMimeType: "application/json",
        responseSchema: draftsResponseSchema() as any,
        ...thinkingConfigFor(model),
      },
    }));
    const parsed = parseDraftsResponse(response.text);
    if (parsed.ok === false) return res.status(502).json({ message: parsed.error, code: "ai_bad_output" });
    const [row] = await db.insert(socialGenerations).values({
      userId: req.user.id, kind: "drafts", idea: input.value.idea, tone: input.value.tone,
      language: input.value.language, result: { drafts: parsed.value, model },
    }).returning({ id: socialGenerations.id, createdAt: socialGenerations.createdAt });
    res.json({ id: row.id, createdAt: row.createdAt, drafts: parsed.value });
  } catch (error: any) {
    return aiError(res, "generate", error);
  }
});

router.post("/translate", async (req: any, res) => {
  const input = validateTranslateInput(req.body);
  if (input.ok === false) return res.status(400).json({ message: input.error });
  try {
    const model = mainModel();
    const response = await withTimeout(requireGenAI().models.generateContent({
      model,
      contents: buildTranslatePrompt(input.value),
      config: { ...thinkingConfigFor(model) },
    }));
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
  imageClient = new GoogleGenAI(options as any);
  return imageClient;
}

router.post("/image", async (req: any, res) => {
  const input = validateImageInput(req.body);
  if (input.ok === false) return res.status(400).json({ message: input.error });
  if (!(await guard(req, res))) return;
  try {
    const model = process.env.SOCIAL_IMAGE_MODEL || DEFAULT_IMAGE_MODEL;
    const response: any = await withTimeout(getImageClient().models.generateContent({
      model,
      contents: buildImagePrompt(input.value.prompt),
      config: { imageConfig: { aspectRatio: input.value.aspectRatio } } as any,
    }));
    const part = response?.candidates?.[0]?.content?.parts?.find((p: any) => p?.inlineData?.data);
    if (!part) return res.status(502).json({ message: "A IA não devolveu imagem. Tente outra descrição.", code: "ai_no_image" });
    await db.insert(socialGenerations).values({
      userId: req.user.id, kind: "image", result: { aspectRatio: input.value.aspectRatio, model },
    });
    // Por agora a imagem vai em base64 (como na app Social). Tarefa "Parar de devolver imagens em
    // base64 no JSON": guardar no armazenamento de ficheiros e devolver só o endereço.
    const mime = part.inlineData.mimeType || "image/png";
    res.json({ imageUrl: `data:${mime};base64,${part.inlineData.data}` });
  } catch (error: any) {
    return aiError(res, "image", error);
  }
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
  res.json(rows.map((r) => ({ ...r, drafts: (r.result as any)?.drafts || [], result: undefined })));
});

export default router;
