// Retirar uma resposta já publicada (POST /api/inbox/:reviewId/unpublish). Só no Google, no
// Facebook e no Instagram (comentários, RJ-16.2), publicadas pela app: no TripAdvisor e no Booking (publicadas à mão) a app não as
// consegue apagar. Usado pela web (components/Inbox.tsx) e pela app (mobile/src/app/review/[id].tsx).
import { publishModeFor } from "./publish-modes.js";

type Item = { platform?: string | null; external_id?: string | null; is_published?: boolean | null; response_id?: number | null };

export function plataformaParaRetirar(item: Item): "google" | "facebook" | "instagram" | null {
  if (!item.is_published || !item.response_id) return null;
  const modo = publishModeFor(item.platform, item.external_id);
  return modo === "google" || modo === "facebook" || modo === "instagram" ? modo : null;
}

export const NOME_PLATAFORMA = { google: "Google", facebook: "Facebook", instagram: "Instagram" } as const;
