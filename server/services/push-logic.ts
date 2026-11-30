/**
 * RJ-11.4: notificações push de novas avaliações (Expo Push). Funções puras, testadas em
 * tests/push-logic.test.ts; o envio e a base de dados ficam em push-service.ts.
 */

export const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
export const EXPO_BATCH = 100; // máximo de mensagens por pedido ao Expo

/** Formato de um token do Expo: ExponentPushToken[...] ou ExpoPushToken[...]. */
export function isExpoPushToken(v: unknown): v is string {
  return typeof v === "string" && v.length <= 200 && /^Expo(nent)?PushToken\[[A-Za-z0-9_\-]+\]$/.test(v);
}

export type NewReviewsGroup = { userId: number; count: number; reviewId: number; author: string | null; rating: number | null; establishment: string | null };
export type PushMessage = { to: string; title: string; body: string; sound: "default"; channelId: string; data: Record<string, unknown> };

/** Uma notificação por telemóvel e por conta: «1 nova avaliação» com o autor, ou «N novas avaliações». */
export function buildNewReviewMessages(groups: NewReviewsGroup[], tokensByUser: Map<number, string[]>): PushMessage[] {
  const out: PushMessage[] = [];
  for (const g of groups) {
    const tokens = tokensByUser.get(g.userId) || [];
    if (!tokens.length || g.count <= 0) continue;
    const stars = g.rating ? ` (${g.rating}★)` : "";
    const where = g.establishment ? ` · ${g.establishment}` : "";
    const title = g.count === 1 ? "Nova avaliação" : `${g.count} novas avaliações`;
    const body = g.count === 1
      ? `${g.author || "Um cliente"} deixou uma avaliação${stars}${where}. Toque para responder.`
      : `Tem ${g.count} avaliações por responder${where}. Toque para ver.`;
    for (const to of tokens) {
      out.push({ to, title, body, sound: "default", channelId: "avaliacoes", data: { screen: "inbox", ...(g.count === 1 ? { reviewId: g.reviewId } : {}) } });
    }
  }
  return out;
}

export function chunk<T>(items: T[], size = EXPO_BATCH): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** Tokens que o Expo diz já não existirem (app desinstalada): apagam-se. */
export function deadTokens(messages: PushMessage[], tickets: any[]): string[] {
  const dead: string[] = [];
  tickets.forEach((t, i) => {
    if (t?.status === "error" && t?.details?.error === "DeviceNotRegistered" && messages[i]) dead.push(messages[i].to);
  });
  return dead;
}

/**
 * Avaliações criadas desde $1, por conta: só das contas com telemóvel registado e só as que
 * continuam por responder (nem resposta da plataforma nem resposta publicada pela app).
 */
export const NEW_REVIEWS_SQL = `
  SELECT e.user_id AS "userId", COUNT(*)::int AS count,
         MAX(r.id) AS "reviewId",
         (ARRAY_AGG(r.author_name ORDER BY r.id DESC))[1] AS author,
         (ARRAY_AGG(r.rating ORDER BY r.id DESC))[1] AS rating,
         CASE WHEN COUNT(DISTINCT e.id) = 1 THEN MIN(e.name) END AS establishment
    FROM reviews r JOIN establishments e ON e.id = r.establishment_id
   WHERE r.created_at >= $1 AND r.external_response_text IS NULL
     AND NOT EXISTS (SELECT 1 FROM responses s WHERE s.review_id = r.id AND s.is_published = true)
     AND EXISTS (SELECT 1 FROM push_tokens t WHERE t.user_id = e.user_id)
   GROUP BY e.user_id`;
