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

/** Avaliação do Google já guardada. `publishedHere`: a resposta que está no Google foi publicada por esta app. */
export interface StoredGoogleReview {
  id: number;
  externalId: string;
  externalName: string | null;
  rating: number | null;
  reviewText: string | null;
  externalResponseText: string | null;
  publishedHere: boolean;
}

/**
 * O que gravar depois de ler o Google: avaliações novas e só o que mudou nas que já existem
 * (o cliente editou-a, o negócio respondeu ou apagou a resposta no próprio Google).
 */
export function planGoogleSync(stored: StoredGoogleReview[], incoming: Array<GoogleReview & { locationName: string }>) {
  const known = new Map(stored.map((r) => [r.externalId, r]));
  const seen = new Set<string>();
  const inserts: Array<Record<string, any>> = [];
  const updates: Array<{ id: number; set: Record<string, any> }> = [];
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
    // A resposta publicada por esta app está em `responses`: copiá-la para aqui deixava-a presa como «resposta do Google» ao retirá-la.
    if (!old.publishedHere && (reply?.text ?? null) !== old.externalResponseText) {
      set.externalResponseText = reply?.text ?? null;
      set.externalResponseAt = reply?.at ?? null;
    }
    if (Object.keys(set).length > 0) updates.push({ id: old.id, set });
  }
  return { inserts, updates };
}
