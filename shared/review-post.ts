// RJ-16.1 «Transformar em post» (maqueta aprovada a 30/11/2026): uma avaliação de 4 ou 5 estrelas
// passa a post para as redes. Regras puras, usadas pelo servidor, pelo site e pela app.
// A imagem é um cartão com as estrelas e a frase, desenhado no ecrã (sem custo de IA).

export const REVIEW_POST_MIN_RATING = 4;

export const REVIEW_POST_NETWORKS = {
  instagram: { label: "Instagram", aspectRatio: "1:1", maxChars: 2200 },
  facebook: { label: "Facebook", aspectRatio: "1:1", maxChars: 5000 },
  google_business: { label: "Perfil da Empresa no Google", aspectRatio: "4:3", maxChars: 1500 },
  linkedin: { label: "LinkedIn", aspectRatio: "1:1", maxChars: 3000 },
} as const;
export type ReviewPostNetwork = keyof typeof REVIEW_POST_NETWORKS;
export const REVIEW_POST_NETWORK_KEYS = Object.keys(REVIEW_POST_NETWORKS) as ReviewPostNetwork[];
/** Escolhidas à partida (maqueta): Instagram, Facebook e Perfil da Empresa no Google. */
export const REVIEW_POST_DEFAULT_NETWORKS: ReviewPostNetwork[] = ["instagram", "facebook", "google_business"];

/** Como o nome do cliente aparece no post. Por omissão só o primeiro nome e a inicial. */
export type NameMode = "initial" | "none" | "full";
export const NAME_MODES: NameMode[] = ["initial", "none", "full"];

// Nomes genéricos que as plataformas põem quando não há nome: nunca aparecem no post.
const GENERIC = /^(cliente|customer|utilizador|user|an[oó]nimo|anonymous|a google user|um utilizador do google)\b/i;

/** «Ana Ribeiro» -> «Ana R.» (initial), «» (none) ou «Ana Ribeiro» (full). */
export function customerDisplayName(author: string | null | undefined, mode: NameMode): string {
  const name = String(author || "").replace(/\s+/g, " ").trim();
  if (!name || mode === "none" || GENERIC.test(name)) return "";
  if (mode === "full") return name;
  const parts = name.split(" ");
  if (parts.length === 1) return parts[0];
  const last = parts[parts.length - 1].replace(/[^\p{L}]/gu, "");
  return last ? `${parts[0]} ${last.charAt(0).toUpperCase()}.` : parts[0];
}

/**
 * Frase para o cartão: as primeiras frases que cabem em `max` caracteres; se a primeira já não
 * couber, corta na última palavra e põe reticências.
 */
export function reviewQuote(text: string | null | undefined, max = 140): string {
  const clean = String(text || "").slice(0, 5000).replace(/\s+/g, " ").trim().replace(/^["“”«»']+|["“”«»']+$/g, "").trim();
  if (clean.length <= max) return clean;
  const sentences = clean.match(/[^.!?…]+[.!?…]+|[^.!?…]+$/g) || [clean];
  let out = "";
  for (const s of sentences) {
    const next = (out + " " + s.trim()).trim();
    if (next.length > max) break;
    out = next;
  }
  if (out) return out;
  const cut = clean.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.5 ? cut.slice(0, space) : cut).replace(/[,;:\s]+$/, "")}…`;
}

const PLATFORM_NAMES: Record<string, string> = { google: "Google", facebook: "Facebook", tripadvisor: "Tripadvisor", booking: "Booking.com", instagram: "Instagram" };
export const reviewPlatformName = (p: string | null | undefined) => PLATFORM_NAMES[String(p || "").toLowerCase()] || "";

/** Linha de assinatura do cartão: «— Ana R., no Google · O Pátio». */
export function cardSignature(input: { name: string; platform: string | null | undefined; business?: string | null; lang?: "pt" | "en" | "es" }): string {
  const where = reviewPlatformName(input.platform);
  const on = input.lang === "en" ? "on" : input.lang === "es" ? "en" : "no";
  const who = input.name ? `${input.name}${where ? `, ${on} ${where}` : ""}` : (where ? `${input.lang === "en" ? "Review on" : input.lang === "es" ? "Reseña en" : "Avaliação no"} ${where}` : "");
  const business = String(input.business || "").trim();
  return [who ? `— ${who}` : "", business].filter(Boolean).join(" · ");
}

export function canTurnIntoPost(rating: number | null | undefined, text: string | null | undefined): boolean {
  return Number(rating) >= REVIEW_POST_MIN_RATING && String(text || "").trim().length >= 10;
}

/**
 * Logótipo do cartão: a imagem de perfil do módulo Social, só quando está guardada no próprio
 * Responder Já (data URL PNG, JPEG ou WebP). Uma imagem de outro site impediria o browser de
 * exportar o cartão (canvas «contaminado»), por isso fica de fora.
 */
export function cardLogo(avatar: unknown): string | null {
  return typeof avatar === "string" && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(avatar) ? avatar : null;
}
