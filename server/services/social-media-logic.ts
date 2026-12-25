/**
 * Módulo Social: imagens guardadas no servidor, novas tentativas, custo por geração e texto
 * alternativo. Funções puras (testadas em tests/social-media-logic.test.ts).
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { SOCIAL_LANGUAGES } from "./social-logic.js";

// ---- Tempo ------------------------------------------------------------------------------------
// A função da Vercel morre aos 60 s (vercel.json). Antes, o limite da IA era também 60 s, por isso
// a pessoa recebia o corte da Vercel (504 sem mensagem) em vez da nossa mensagem.

/** Tempo total que o pedido pode gastar com a IA (com margem para gravar e responder). */
export const SOCIAL_AI_BUDGET_MS = 50_000;
/** Com fotos ou vídeo (Social PR 1): um vídeo de 3 minutos demora mais a ler. Cabe nos 120 s da função (vercel.json). */
export const MEDIA_AI_BUDGET_MS = 100_000;
/** Uma nova tentativa só se ainda houver este tempo. */
export const SOCIAL_RETRY_MIN_MS = 20_000;

/** A IA respondeu, mas sem imagem: costuma resolver-se pedindo outra vez. */
export const NO_IMAGE = "ai_no_image";
/** Recusa por regras de conteúdo da Google: repetir o mesmo pedido dá o mesmo. */
export const refusedImage = (response: any): boolean => !!response?.promptFeedback?.blockReason
  || /SAFETY|PROHIBITED|RECITATION|BLOCKLIST|SPII/i.test(String(response?.candidates?.[0]?.finishReason || ""));

/** A Google recusou por falta de capacidade (429): não fez nada nem cobrou. Passa em segundos ou num minuto. */
export const isAiBusy = (error: any): boolean => !!error
  && (Number(error?.status ?? error?.code) === 429 || /resource_exhausted/i.test(String(error?.message || "")));
/** Esperas antes de cada nova tentativa quando a Google não tem capacidade: cada vez mais longas, como ela pede. */
export const BUSY_WAITS_MS = [2_000, 6_000, 14_000];
/** Tempo que tem de sobrar depois da espera: uma imagem demora 9 a 10 s. */
const BUSY_RETRY_MIN_MS = 15_000;

/** Erros passageiros da IA (sobrecarga, limite de pedidos, rede) em que vale a pena repetir. */
export function isTransientAiError(error: any): boolean {
  if (!error) return false;
  if (error?.message === "timeout" || error?.name === "TimeoutError") return false; // já gastou o tempo
  if (error?.code === NO_IMAGE) return true;
  const status = Number(error?.status ?? error?.code ?? error?.response?.status);
  if ([429, 500, 502, 503, 504].includes(status)) return true;
  const text = String(error?.message || error).toLowerCase();
  return /(resource_exhausted|unavailable|overloaded|try again|econnreset|etimedout|socket hang up|fetch failed|deadline)/.test(text);
}

/**
 * Corre `attempt` com o tempo que resta; se falhar com um erro passageiro e ainda houver tempo,
 * espera um pouco e tenta uma segunda vez. Sem capacidade na Google (429), tenta até quatro vezes: a 24/12/2026, com uma só
 * repetição ao fim de 1,5 s, um carrossel de 5 imagens parava à quarta.
 */
export async function withAiRetry<T>(
  attempt: (timeoutMs: number) => Promise<T>,
  opts: { budgetMs?: number; now?: () => number; sleep?: (ms: number) => Promise<void>; waitMs?: number } = {},
): Promise<{ value: T; attempts: number }> {
  const now = opts.now ?? Date.now;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const deadline = now() + (opts.budgetMs ?? SOCIAL_AI_BUDGET_MS);
  /** O erro leva quantas tentativas foram feitas (`aiAttempts`), para o ecrã o dizer. */
  const tag = (error: any, n: number) => { if (error && typeof error === "object") error.aiAttempts = n; return error; };
  for (let n = 1; ; n++) {
    try {
      return { value: await attempt(deadline - now()), attempts: n };
    } catch (error) {
      const busy = isAiBusy(error);
      // Até 20 % a mais, ao acaso: pedidos recusados ao mesmo tempo não voltam todos no mesmo segundo.
      const waitMs = busy ? (BUSY_WAITS_MS[n - 1] ?? 0) * (1 + Math.random() / 5) : opts.waitMs ?? 1500;
      const last = n > (busy ? BUSY_WAITS_MS.length : 1);
      if (last || !isTransientAiError(error) || deadline - now() - waitMs < (busy ? BUSY_RETRY_MIN_MS : SOCIAL_RETRY_MIN_MS)) throw tag(error, n);
      await sleep(waitMs);
    }
  }
}

// ---- Custo -------------------------------------------------------------------------------------

export type AiUsage = { inputTokens: number; outputTokens: number; totalTokens: number };

/** Tokens gastos, lidos da resposta do Gemini (usageMetadata). Zeros se a resposta não os trouxer. */
export function usageFromResponse(response: any): AiUsage {
  const m = response?.usageMetadata || {};
  const inputTokens = Number(m.promptTokenCount) || 0;
  const outputTokens = (Number(m.candidatesTokenCount) || 0) + (Number(m.thoughtsTokenCount) || 0);
  const totalTokens = Number(m.totalTokenCount) || inputTokens + outputTokens;
  return { inputTokens, outputTokens, totalTokens };
}

/** Linha de registo estruturada (JSON) por geração, para os registos da Vercel. */
export function generationLogLine(e: {
  kind: "drafts" | "drafts_media" | "image" | "translate" | "review_post" | "carousel_plan" | "carousel_image" | "trends" | "video_clip" | "video_extend"; model: string; userId: number; ms: number; attempts: number; usage: AiUsage; ok: boolean; error?: string;
}): string {
  return JSON.stringify({ evt: "social_generation", ...e, error: e.error ? e.error.slice(0, 200) : undefined });
}

// ---- Imagens guardadas ------------------------------------------------------------------------

export const IMAGE_LINK_TTL_S = 7 * 24 * 3600;
const ALLOWED_MIME = new Set(["image/png", "image/jpeg", "image/webp"]);
export const IMAGE_MAX_BYTES = 8 * 1024 * 1024;

/** Imagem devolvida pela IA (base64) → bytes, ou erro se não for uma imagem aceite. */
export function decodeImagePart(part: any): { ok: true; mime: string; bytes: Buffer } | { ok: false; error: string } {
  const data = part?.inlineData?.data;
  const mime = String(part?.inlineData?.mimeType || "image/png").toLowerCase();
  if (typeof data !== "string" || !data) return { ok: false, error: "sem imagem" };
  if (!ALLOWED_MIME.has(mime)) return { ok: false, error: `tipo ${mime} não aceite` };
  const bytes = Buffer.from(data, "base64");
  if (!bytes.length) return { ok: false, error: "imagem vazia" };
  if (bytes.length > IMAGE_MAX_BYTES) return { ok: false, error: "imagem demasiado grande" };
  return { ok: true, mime, bytes };
}

/**
 * O <img> do ecrã não envia a sessão (token do Clerk). Por isso o endereço da imagem leva uma
 * assinatura (HMAC) com o id da imagem, o utilizador e a validade: só quem gerou a recebe.
 */
export function signImageLink(id: number, userId: number, expiresAt: number, secret: string): string {
  const sig = createHmac("sha256", secret).update(`social-image.${id}.${userId}.${expiresAt}`).digest("base64url");
  return `/api/social/images/${id}?u=${userId}&e=${expiresAt}&s=${sig}`;
}

export function verifyImageLink(
  q: { id: unknown; u: unknown; e: unknown; s: unknown }, secret: string, nowS = Math.floor(Date.now() / 1000),
): { ok: true; id: number; userId: number } | { ok: false } {
  const id = Number(q.id), userId = Number(q.u), exp = Number(q.e);
  if (![id, userId, exp].every((n) => Number.isInteger(n) && n > 0) || typeof q.s !== "string") return { ok: false };
  if (exp < nowS) return { ok: false };
  const expected = createHmac("sha256", secret).update(`social-image.${id}.${userId}.${exp}`).digest();
  let given: Buffer;
  try { given = Buffer.from(q.s, "base64url"); } catch { return { ok: false }; }
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return { ok: false };
  return { ok: true, id, userId };
}

// ---- Texto alternativo (RJ-16.6) --------------------------------------------------------------

export const ALT_TEXT_MAX = 250;

/** Pedido ao modelo de imagem: além da imagem, uma frase curta a descrevê-la (texto alternativo). */
export function buildImagePromptWithAlt(imagePrompt: string, language: string): string {
  const lang = SOCIAL_LANGUAGES[language] || SOCIAL_LANGUAGES["pt-PT"];
  return `${imagePrompt}

Also reply, as text, with one short sentence in ${lang} (max 200 characters) describing what the image shows, for people who use a screen reader. Plain text only, no quotes.`;
}

/** Texto alternativo: a frase que o modelo devolveu, limpa; senão, a partir da descrição pedida. */
export function altTextFromParts(parts: any[], fallbackPrompt: string): string {
  const fromModel = (parts || [])
    .filter((p) => typeof p?.text === "string" && !p?.thought)
    .map((p) => p.text).join(" ")
    .replace(/[*_#`"“”]/g, "").replace(/\s+/g, " ").trim();
  const text = fromModel || `Imagem: ${String(fallbackPrompt || "").replace(/\s+/g, " ").trim()}`;
  return text.length > ALT_TEXT_MAX ? `${text.slice(0, ALT_TEXT_MAX - 1).trimEnd()}…` : text;
}

// ---- Biblioteca e exportação (maqueta aprovada a 30/11/2026) ---------------------------------

const NETWORKS = ["LinkedIn", "X", "Instagram", "Facebook", "TikTok"];
/** Rede da imagem (só os nomes conhecidos; o resto fica vazio). */
export function networkLabel(v: unknown): string | null {
  const s = String(v ?? "").trim();
  return NETWORKS.find((n) => n.toLowerCase() === s.toLowerCase()) || null;
}
