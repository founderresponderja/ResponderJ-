/**
 * Social · Carrossel do Instagram (maqueta aprovada pelo Luís a 08/12/2026).
 * Decisões: 1 carrossel = 1 geração; imagens 4:5; texto curto dentro das imagens, com aviso de que
 * a IA pode errar letras; só nos planos pagos Profissional e Agência (shared/plans.ts, socialCarousel).
 *
 * Fluxo: o servidor pede à IA um plano (estilo comum + uma descrição e um texto por imagem) e grava-o
 * (conta 1 geração). Depois o browser pede as imagens uma a uma (cada pedido cabe nos 60 s da Vercel);
 * cada imagem pode ser feita até CAROUSEL_LIMITS.attemptsPerSlide vezes, sem gastar mais gerações.
 * Funções puras: tests/social-carousel.test.ts.
 */
import { PLANS, normalizePlan } from "../../shared/plans.js";
import { IDEA_MAX, IDEA_MIN, SOCIAL_LANGUAGES, extractJsonObject } from "./social-logic.js";

export const CAROUSEL_LIMITS = {
  minSlides: 2,
  maxSlides: 10,
  aspectRatio: "4:5",
  hintMax: 300,
  captionMax: 2200,
  overlayMax: 40,
  /** Primeira imagem + 2 refazeres por imagem: trava o custo de um carrossel (10 × 3 = 30 imagens no máximo). */
  attemptsPerSlide: 3,
  /**
   * Teto de pedidos ao modelo de imagem por carrossel. Só se devolve quando a Google recusa por falta de capacidade (#131, #228):
   * a tentativa de uma imagem volta quando a IA falha, mas a chamada pode ter sido paga (o tempo
   * limite não cancela o pedido). Assim «Tentar outra vez» não fica sem fim.
   */
  callsPerSlide: 3,
} as const;

/** Pedidos ao modelo de imagem permitidos num carrossel de `slides` imagens. */
export const carouselCallCap = (slides: number) => slides * CAROUSEL_LIMITS.callsPerSlide;

/** Pedidos de imagem que ainda restam ao carrossel inteiro (o painel mostra o menor entre este e o da imagem). */
export const carouselCallsLeft = (slides: number, calls: unknown) => Math.max(0, carouselCallCap(slides) - (Number(calls) || 0));

// SQL das imagens do carrossel ($1 carrossel, $2 utilizador, $3 posição da imagem). Testado num Postgres
// real (PGlite) em tests/social-carousel-sql.test.ts.

/** Reserva uma tentativa da imagem e uma chamada do carrossel numa só instrução ($4 tentativas por imagem, $5 teto do carrossel). */
export const RESERVE_IMAGE_SQL = `UPDATE social_generations
    SET result = jsonb_set(
      jsonb_set(result, ARRAY['attempts', $3::text], to_jsonb(COALESCE((result->'attempts'->>$3::int)::int, 0) + 1)),
      '{calls}', to_jsonb(COALESCE((result->>'calls')::int, 0) + 1))
  WHERE id = $1 AND user_id = $2 AND kind = 'carousel'
    AND COALESCE((result->'attempts'->>$3::int)::int, 0) < $4
    AND COALESCE((result->>'calls')::int, 0) < $5
  RETURNING (result->'attempts'->>$3::int)::int AS used, (result->>'calls')::int AS calls`;

/** A IA falhou: devolve a tentativa da imagem (as chamadas do carrossel não voltam). */
export const GIVE_BACK_ATTEMPT_SQL = `UPDATE social_generations
    SET result = jsonb_set(result, ARRAY['attempts', $3::text], to_jsonb(GREATEST(COALESCE((result->'attempts'->>$3::int)::int, 1) - 1, 0)))
  WHERE id = $1 AND user_id = $2 AND kind = 'carousel'`;

/** A Google recusou por falta de capacidade: não fez nem cobrou nada, por isso volta também a chamada do carrossel. */
export const GIVE_BACK_CALL_SQL = `UPDATE social_generations
    SET result = jsonb_set(
      jsonb_set(result, ARRAY['attempts', $3::text], to_jsonb(GREATEST(COALESCE((result->'attempts'->>$3::int)::int, 1) - 1, 0))),
      '{calls}', to_jsonb(GREATEST(COALESCE((result->>'calls')::int, 1) - 1, 0)))
  WHERE id = $1 AND user_id = $2 AND kind = 'carousel'`;

/** Grava a imagem feita na posição ($4 id da imagem). */
export const SET_IMAGE_SQL = `UPDATE social_generations
    SET result = jsonb_set(result, ARRAY['images', $3::text], to_jsonb($4::int))
  WHERE id = $1 AND user_id = $2 AND kind = 'carousel'`;

type Result<T> = { ok: true; value: T } | { ok: false; error: string };
const clean = (v: unknown) => (typeof v === "string" ? v.replace(/\u0000/g, "").replace(/\s+/g, " ").trim() : "");

/** O carrossel está no plano da conta? Administradores: sempre. */
export function carouselAllowed(user: { subscriptionPlan?: string | null; selectedPlan?: string | null; isAdmin?: boolean | null; isSuperAdmin?: boolean | null }): boolean {
  if (user?.isAdmin || user?.isSuperAdmin) return true;
  return PLANS[normalizePlan(user?.subscriptionPlan || user?.selectedPlan)].socialCarousel;
}

export interface CarouselInput { idea: string; caption: string; hint: string; slides: number; language: string }

export function validateCarouselInput(body: any): Result<CarouselInput> {
  const idea = clean(body?.idea);
  if (idea.length < IDEA_MIN) return { ok: false, error: "Escreva a ideia do post (pelo menos 3 caracteres)." };
  if (idea.length > IDEA_MAX) return { ok: false, error: `A ideia tem mais de ${IDEA_MAX} caracteres.` };
  const slides = Number(body?.slides);
  if (!Number.isInteger(slides) || slides < CAROUSEL_LIMITS.minSlides || slides > CAROUSEL_LIMITS.maxSlides) {
    return { ok: false, error: `O carrossel tem de ter de ${CAROUSEL_LIMITS.minSlides} a ${CAROUSEL_LIMITS.maxSlides} imagens.` };
  }
  const hint = clean(body?.hint);
  if (hint.length > CAROUSEL_LIMITS.hintMax) return { ok: false, error: `A descrição tem mais de ${CAROUSEL_LIMITS.hintMax} caracteres.` };
  const caption = typeof body?.caption === "string" ? body.caption.replace(/\u0000/g, "").trim().slice(0, CAROUSEL_LIMITS.captionMax) : "";
  const language = String(body?.language ?? "pt-PT");
  if (!SOCIAL_LANGUAGES[language]) return { ok: false, error: "Língua inválida." };
  return { ok: true, value: { idea, caption, hint, slides, language } };
}

export function buildCarouselPlanPrompt(input: CarouselInput): string {
  const lang = SOCIAL_LANGUAGES[input.language];
  return `Plan an Instagram carousel of exactly ${input.slides} images for a local business.
Post idea: ${input.idea}
${input.caption ? `Instagram caption already written:\n${input.caption}\n` : ""}${input.hint ? `What the images should show (from the user): ${input.hint}\n` : ""}
Rules:
- The images are a coherent series: same visual style, colour palette, lighting and camera, so they look like one carousel. Describe that shared style once in "style" (English).
- Image 1 must make people stop scrolling; the last image ends with a call to action.
- For each image give: "imagePrompt" (English, what the image shows, without the shared style), "overlayText" (in ${lang}, at most 5 words, the short text written on the image; correct spelling and accents) and "description" (in ${lang}, one short sentence describing the image for people who use a screen reader).
- Return JSON only.`;
}

export function carouselPlanSchema(slides: number): Record<string, any> {
  return {
    type: "OBJECT",
    properties: {
      style: { type: "STRING" },
      slides: {
        type: "ARRAY", minItems: slides, maxItems: slides,
        items: {
          type: "OBJECT",
          properties: { imagePrompt: { type: "STRING" }, overlayText: { type: "STRING" }, description: { type: "STRING" } },
          required: ["imagePrompt", "overlayText", "description"],
        },
      },
    },
    required: ["style", "slides"],
  };
}

export interface CarouselSlide { imagePrompt: string; overlayText: string; description: string }
export interface CarouselPlan { style: string; slides: CarouselSlide[] }

const cut = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);

/** Lê o plano devolvido pela IA. Exige exatamente `slides` imagens com descrição. */
export function parseCarouselPlan(text: string, slides: number): Result<CarouselPlan> {
  const json = extractJsonObject(text);
  if (!json) return { ok: false, error: "A IA não devolveu um resultado válido. Tente outra vez." };
  let data: any;
  try { data = JSON.parse(json); } catch { return { ok: false, error: "A IA não devolveu um resultado válido. Tente outra vez." }; }
  const list: any[] = Array.isArray(data?.slides) ? data.slides : [];
  const parsed = list.slice(0, slides).map((s) => ({
    imagePrompt: cut(clean(s?.imagePrompt), 600),
    overlayText: cut(clean(s?.overlayText).replace(/^["'«»“”]+|["'«»“”]+$/g, ""), CAROUSEL_LIMITS.overlayMax),
    description: cut(clean(s?.description), 250),
  }));
  if (parsed.length < slides || parsed.some((s) => s.imagePrompt.length < 5)) {
    return { ok: false, error: "A IA não devolveu um resultado válido. Tente outra vez." };
  }
  return { ok: true, value: { style: cut(clean(data?.style), 400), slides: parsed } };
}

/** Pedido ao modelo de imagem para uma imagem do carrossel: estilo comum + texto exato na imagem. */
export function buildCarouselImagePrompt(plan: { style: string }, slide: CarouselSlide, index: number, total: number, language: string): string {
  const lang = SOCIAL_LANGUAGES[language] || SOCIAL_LANGUAGES["pt-PT"];
  const overlay = slide.overlayText
    ? `Write exactly this text on the image, large and easy to read, in ${lang}, with correct spelling and accents: "${slide.overlayText}". No other words, letters or logos.`
    : "Do not include any words, text or letters in the image.";
  return `Image ${index + 1} of ${total} of an Instagram carousel, vertical 4:5. ${slide.imagePrompt}
Shared style of the whole carousel: ${plan.style}
${overlay}`;
}

export { swipeHint, withSwipeHint } from "../../shared/social-carousel.js";
