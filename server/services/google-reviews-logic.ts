// Avaliações do Google (22/12/2026): o que se guarda de cada uma, sem rede nem base de dados
// (tests/google-publicar.test.ts). API: https://developers.google.com/my-business/reference/rest/v4/accounts.locations.reviews
import { sentimentFromRating } from "../../shared/sentiment.js";

/** Avaliação como a API do Google a devolve. */
export interface GoogleReview {
  name?: string;
  reviewId?: string;
  reviewer?: { displayName?: string };
  starRating?: string | number;
  comment?: string;
  createTime?: string;
  reviewReply?: { comment?: string; updateTime?: string; reviewReplyState?: string };
}

const FULL_NAME = /^accounts\/[^/]+\/locations\/[^/]+\/reviews\/[^/]+$/;

/** A API só responde a uma avaliação pelo nome completo; o reviewId sozinho dá sempre 404. */
export const isGoogleReviewName = (name?: string | null): name is string => FULL_NAME.test(String(name || ""));

/** Nome completo da avaliação. `parent` é o local de onde veio (accounts/{conta}/locations/{local}). */
export function googleReviewName(review: GoogleReview, parent: string): string | null {
  if (isGoogleReviewName(review.name)) return review.name;
  const name = `${parent}/reviews/${review.reviewId || ""}`;
  return isGoogleReviewName(name) ? name : null;
}

/** starRating vem como ONE..FIVE (ou STAR_RATING_UNSPECIFIED). RJ-4.2: ONE e TWO já foram lidos como 3. */
export function googleRating(starRating: unknown): number | null {
  const map: Record<string, number> = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 };
  if (typeof starRating === "number" && starRating >= 1 && starRating <= 5) return Math.round(starRating);
  return map[String(starRating ?? "").trim().toUpperCase()] ?? null;
}

/** Resposta do negócio que está no Google. Uma resposta recusada pela moderação não aparece a ninguém: não conta. */
export function googleOwnerReply(review?: GoogleReview | null): { text: string; at: Date | null } | null {
  const reply = review?.reviewReply;
  const text = String(reply?.comment || "").trim();
  if (!text || reply?.reviewReplyState === "REJECTED") return null;
  return { text, at: reply?.updateTime ? new Date(reply.updateTime) : null };
}

/** O mesmo texto? O Google pode mexer em espaços e mudanças de linha. */
export const sameReply = (a?: string | null, b?: string | null) => tidy(a) === tidy(b);
const tidy = (s?: string | null) => String(s || "").replace(/\s+/g, " ").trim();

/** Local do Perfil da Empresa. `name`: o nome completo que a API das avaliações pede (accounts/…/locations/…). */
export interface GoogleLocation { name: string; label: string }

export interface RawGoogleLocation {
  account: string;
  name: string;
  title?: string;
  storefrontAddress?: { sublocality?: string; locality?: string; addressLines?: string[] };
}

/** O mesmo local pode aparecer por duas contas (a da pessoa e a de um grupo): compara-se só pelo código dele. */
export const locationId = (name?: string | null) => String(name || "").split("locations/")[1] || "";

/** Nome à vista de cada local: «O Pátio · Cais do Sodré». Se dois ficarem iguais, levam também a morada. */
export function toGoogleLocations(raw: RawGoogleLocation[]): GoogleLocation[] {
  const seen = new Set<string>();
  const unique = raw.filter(({ name }) => {
    const id = locationId(name);
    return !!id && !seen.has(id) && !!seen.add(id);
  });
  const short = unique.map((l) => [l.title?.trim() || locationId(l.name), l.storefrontAddress?.sublocality || l.storefrontAddress?.locality].filter(Boolean).join(" · "));
  return unique.map((l, i) => {
    const street = l.storefrontAddress?.addressLines?.[0];
    const repeated = short.indexOf(short[i]) !== short.lastIndexOf(short[i]);
    return { name: l.name.startsWith("accounts/") ? l.name : `${l.account}/${l.name}`, label: repeated && street ? `${short[i]}, ${street}` : short[i] };
  });
}

/** Avaliação do Google já guardada. `ours`: a resposta desta app que a Caixa de entrada mostra (a mais recente). */
export interface StoredGoogleReview {
  id: number;
  externalId: string;
  externalName: string | null;
  rating: number | null;
  reviewText: string | null;
  externalResponseText: string | null;
  /** `recent`: publicada há menos de 1 hora. */
  ours: { id: number; text: string; accepted: boolean; published: boolean; recent: boolean } | null;
}

/**
 * O que gravar depois de ler o Google: avaliações novas e só o que mudou nas que já existem (o cliente editou-a,
 * o negócio respondeu, mudou ou apagou a resposta no próprio Google). `replies`: respostas desta app que passam a
 * publicadas (`publishedAt`) ou deixam de o estar (null).
 */
export function planGoogleSync(stored: StoredGoogleReview[], incoming: Array<GoogleReview & { locationName: string }>) {
  const known = new Map(stored.map((r) => [r.externalId, r]));
  const seen = new Set<string>();
  const inserts: Array<Record<string, any>> = [];
  const updates: Array<{ id: number; set: Record<string, any> }> = [];
  const replies: Array<{ id: number; publishedAt: Date | null }> = [];
  for (const review of incoming) {
    const externalId = String(review.reviewId || review.name || "");
    if (!externalId || seen.has(externalId)) continue;
    seen.add(externalId);
    const externalName = googleReviewName(review, review.locationName);
    const rating = googleRating(review.starRating);
    const reviewText = review.comment || "";
    const reply = googleOwnerReply(review);
    const old = known.get(externalId);
    if (!old) {
      inserts.push({
        platform: "google", externalId, externalName, rating, reviewText,
        authorName: review.reviewer?.displayName || "Cliente Google",
        language: "pt",
        // RJ-4.3: sentimento de base pelas estrelas, sem chamar a IA; a geração de resposta substitui-o.
        sentiment: sentimentFromRating(rating),
        reviewDate: review.createTime ? new Date(review.createTime) : new Date(),
        externalResponseText: reply?.text ?? null,
        externalResponseAt: reply?.at ?? null,
      });
      continue;
    }
    const set: Record<string, any> = {};
    if (externalName && externalName !== old.externalName) set.externalName = externalName;
    if (reviewText !== (old.reviewText ?? "")) set.reviewText = reviewText;
    if (rating !== null && rating !== old.rating) { set.rating = rating; set.sentiment = sentimentFromRating(rating); }
    // O Google manda: a resposta que lá está ou é a nossa (mesmo que a ligação tenha caído antes de ficar registada) ou é do dono.
    const { ours } = old;
    const isOurs = !!reply && !!ours?.accepted && sameReply(reply.text, ours.text);
    // Acabada de publicar, pode ainda não aparecer na lista do Google: não a dar como apagada.
    const notListedYet = !reply && !!ours?.published && ours.recent;
    if (ours && !notListedYet && ours.published !== isOurs) replies.push({ id: ours.id, publishedAt: isOurs ? reply!.at ?? new Date() : null });
    const external = isOurs ? null : reply;
    if ((external?.text ?? null) !== old.externalResponseText) {
      set.externalResponseText = external?.text ?? null;
      set.externalResponseAt = external?.at ?? null;
    }
    if (Object.keys(set).length > 0) updates.push({ id: old.id, set });
  }
  return { inserts, updates, replies };
}
