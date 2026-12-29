// RJ-16.1 «Transformar em post»: pedido à IA e leitura da resposta (sem base de dados, testável).
import { SEO_RULES, enforceHashtags, localSeoLines, seoGuide } from "./social-seo.js";
import {
  NAME_MODES, REVIEW_POST_DEFAULT_NETWORKS, REVIEW_POST_NETWORKS, REVIEW_POST_NETWORK_KEYS, reviewPlatformName,
  type NameMode, type ReviewPostNetwork,
} from "../../shared/review-post.js";
import { safePersonName } from "./customer-name.js";
import { UNTRUSTED_RULE, untrusted } from "./untrusted-text.js";
import {
  SOCIAL_LANGUAGES, SOCIAL_TONES, extractJsonObject, profilePromptLines, truncateTo,
  type SocialDraft, type SocialProfileFields, type SocialTone,
} from "./social-logic.js";

type Result<T> = { ok: true; value: T } | { ok: false; error: string };

export function validateFromReviewInput(body: any): Result<{ reviewId: number; nameMode: NameMode; networks: ReviewPostNetwork[]; language: string; tone: SocialTone | null }> {
  const reviewId = Number(body?.reviewId);
  if (!Number.isInteger(reviewId) || reviewId <= 0) return { ok: false, error: "Avaliação inválida." };
  const nameMode = (body?.nameMode ?? "initial") as NameMode;
  if (!NAME_MODES.includes(nameMode)) return { ok: false, error: "Opção do nome inválida." };
  const raw = Array.isArray(body?.networks) && body.networks.length ? body.networks : REVIEW_POST_DEFAULT_NETWORKS;
  const networks = REVIEW_POST_NETWORK_KEYS.filter((k) => raw.includes(k));
  if (!networks.length || networks.length !== new Set(raw).size) return { ok: false, error: "Escolha pelo menos uma rede válida." };
  const language = String(body?.language ?? "pt-PT");
  if (!SOCIAL_LANGUAGES[language]) return { ok: false, error: "Língua inválida." };
  const tone = body?.tone == null || body.tone === "" ? null : String(body.tone) as SocialTone;
  if (tone !== null && !(SOCIAL_TONES as readonly string[]).includes(tone)) return { ok: false, error: "Tom inválido." };
  return { ok: true, value: { reviewId, nameMode, networks, language, tone } };
}

// Hashtags e primeira linha: regras de SEO por rede (server/services/social-seo.ts).
const GUIDE: Record<ReviewPostNetwork, string> = {
  instagram: `storytelling, a few emojis, a call to action. ${seoGuide("instagram")}`,
  facebook: `warm and conversational, thanks the customer, invites others to visit. ${seoGuide("facebook")}`,
  google_business: `a Google Business Profile update: plain and direct, 2-4 sentences, ends with an invitation to visit or book. ${seoGuide("google_business")}`,
  linkedin: `professional, about the team's work and customer care. ${seoGuide("linkedin")}`,
};

export function buildReviewPostPrompt(input: {
  reviewText: string; rating: number; customer: string; platform: string | null; networks: ReviewPostNetwork[]; language: string; tone: SocialTone;
}, profile?: SocialProfileFields | null, seo?: { keywords?: unknown; businessType?: unknown } | null): string {
  const lang = SOCIAL_LANGUAGES[input.language];
  const where = reviewPlatformName(input.platform) || "an online platform";
  const customer = safePersonName(input.customer);
  const who = customer ? `The customer is called "${customer}" in the post; use exactly that, never a fuller name.` : "Do not name the customer at all.";
  return `Write social media posts for a local business that share a real ${input.rating}-star customer review left on ${where}. ${UNTRUSTED_RULE}
Review:
${untrusted(input.reviewText)}
${who}
Thank the customer, quote at most one short sentence of the review word for word between quotation marks, and never invent details that are not in the review.
${profilePromptLines(profile)}${localSeoLines(seo)}
Tone: ${input.tone}.
Write ALL post copy in ${lang}.

Networks:
${input.networks.map((n, i) => `${i + 1}. ${n}: ${GUIDE[n]}. Max ${REVIEW_POST_NETWORKS[n].maxChars} characters.`).join("\n")}`;
}

export function reviewPostResponseSchema(networks: ReviewPostNetwork[]): Record<string, any> {
  const post = { type: "OBJECT", properties: { content: { type: "STRING" } }, required: ["content"] };
  return { type: "OBJECT", properties: Object.fromEntries(networks.map((n) => [n, post])), required: [...networks] };
}

/** Lê a resposta: exige texto em cada rede pedida e corta o que passar o limite. Sem imagem por IA (o cartão é desenhado). */
export function parseReviewPostResponse(text: string | null | undefined, networks: ReviewPostNetwork[], keepHashtags: string[] = []): Result<SocialDraft[]> {
  const json = extractJsonObject(text || "");
  if (!json) return { ok: false, error: "A IA não devolveu um resultado válido. Tente outra vez." };
  let data: any;
  try { data = JSON.parse(json); } catch { return { ok: false, error: "A IA não devolveu um resultado válido. Tente outra vez." }; }
  const drafts: SocialDraft[] = [];
  for (const n of networks) {
    const raw = typeof data?.[n]?.content === "string" ? data[n].content.replace(/\u0000/g, "").trim() : "";
    const content = raw ? enforceHashtags(raw, SEO_RULES[n].hashtags[1], keepHashtags).text : raw;
    const rules = REVIEW_POST_NETWORKS[n];
    if (!content) return { ok: false, error: `Faltou o texto para ${rules.label}. Tente outra vez.` };
    const fitted = truncateTo(content, rules.maxChars);
    drafts.push({ platform: n as any, label: rules.label, content: fitted, imagePrompt: "", imageDescription: "", aspectRatio: rules.aspectRatio, truncated: fitted !== content });
  }
  return { ok: true, value: drafts };
}
