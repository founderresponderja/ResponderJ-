// RJ-4.7: como se publica a resposta em cada plataforma.
// - "google", "facebook" e "instagram" (comentários, RJ-16.2): pela API, quando veio da sincronização.
// - "assisted": a plataforma não deixa responder por API (TripAdvisor, Booking) ou a review foi
//   adicionada à mão. A app copia a resposta e abre a página da plataforma; a pessoa cola e
//   marca como publicada.

export type PublishMode = "google" | "facebook" | "instagram" | "assisted";

const ASSISTED_URLS: Record<string, string> = {
  tripadvisor: "https://www.tripadvisor.com/Owners",
  booking: "https://admin.booking.com/",
  google: "https://business.google.com/reviews",
  facebook: "https://www.facebook.com/",
  instagram: "https://www.instagram.com/",
  thefork: "https://www.theforkmanager.com/",
  airbnb: "https://www.airbnb.com/hosting",
  yelp: "https://biz.yelp.com/",
  uber_eats: "https://merchants.ubereats.com/",
  expedia: "https://apps.expediapartnercentral.com/",
};

export const PLATFORM_LABELS: Record<string, string> = {
  google: "Google", facebook: "Facebook", tripadvisor: "TripAdvisor", booking: "Booking", instagram: "Instagram",
  thefork: "TheFork", airbnb: "Airbnb", yelp: "Yelp", uber_eats: "Uber Eats", expedia: "Expedia",
};

/** Plataformas em que se pode escrever uma avaliação à mão (site e servidor), pela ordem do formulário. */
export const MANUAL_PLATFORMS = ["google", "tripadvisor", "booking", "thefork", "airbnb", "facebook", "instagram", "yelp", "uber_eats", "expedia"] as const;

export function isManualExternalId(externalId?: string | null): boolean {
  return !externalId || String(externalId).startsWith("manual:");
}

export function publishModeFor(platform?: string | null, externalId?: string | null): PublishMode {
  const p = String(platform || "").toLowerCase();
  if (isManualExternalId(externalId)) return "assisted";
  if (p === "google") return "google";
  if (p === "facebook") return "facebook";
  // RJ-16.2: comentários do Instagram (sincronizados pela ligação do Facebook).
  if (p === "instagram") return "instagram";
  return "assisted";
}

/** Página onde a pessoa cola a resposta. */
export function assistedUrlFor(platform?: string | null): string {
  return ASSISTED_URLS[String(platform || "").toLowerCase()] || "https://www.google.com/";
}
