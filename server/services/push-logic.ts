/**
 * RJ-11.4: notificações push de novas avaliações (Expo Push). Funções puras, testadas em
 * tests/push-logic.test.ts; o envio e a base de dados ficam em push-service.ts.
 */

export const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
export const EXPO_RECEIPTS_URL = "https://exp.host/--/api/v2/push/getReceipts";
export const EXPO_BATCH = 100; // máximo de mensagens por pedido ao Expo

/** Formato de um token do Expo: ExponentPushToken[...] ou ExpoPushToken[...]. */
export function isExpoPushToken(v: unknown): v is string {
  return typeof v === "string" && v.length <= 200 && /^Expo(nent)?PushToken\[[A-Za-z0-9_\-]+\]$/.test(v);
}

export type NewReviewsGroup = { userId: number; count: number; reviewId: number; author: string | null; rating: number | null; establishment: string | null };
export type PushMessage = { to: string; title: string; body: string; sound: "default"; channelId: string; data: Record<string, unknown> };
export type PushLang = "pt" | "en" | "es";
export type DeviceToken = { token: string; lang: PushLang };

/** Língua enviada pela app; qualquer outro valor fica em português. */
export const pushLang = (v: unknown): PushLang => (v === "en" || v === "es" ? v : "pt");

const TEXTS = {
  pt: {
    one: "Nova avaliação", many: (n: number) => `${n} novas avaliações`, someone: "Um cliente",
    oneBody: (who: string, extra: string) => `${who} deixou uma avaliação${extra}. Toque para responder.`,
    manyBody: (n: number, where: string) => `Tem ${n} avaliações por responder${where}. Toque para ver.`,
  },
  en: {
    one: "New review", many: (n: number) => `${n} new reviews`, someone: "A customer",
    oneBody: (who: string, extra: string) => `${who} left a review${extra}. Tap to reply.`,
    manyBody: (n: number, where: string) => `You have ${n} reviews to reply to${where}. Tap to see them.`,
  },
  es: {
    one: "Nueva reseña", many: (n: number) => `${n} reseñas nuevas`, someone: "Un cliente",
    oneBody: (who: string, extra: string) => `${who} ha dejado una reseña${extra}. Toque para responder.`,
    manyBody: (n: number, where: string) => `Tiene ${n} reseñas por responder${where}. Toque para verlas.`,
  },
} as const;

/** Uma notificação por telemóvel e por conta, na língua desse telemóvel: «1 nova avaliação» com o autor, ou «N novas avaliações». */
export function buildNewReviewMessages(groups: NewReviewsGroup[], tokensByUser: Map<number, DeviceToken[]>): PushMessage[] {
  const out: PushMessage[] = [];
  for (const g of groups) {
    const devices = tokensByUser.get(g.userId) || [];
    if (!devices.length || g.count <= 0) continue;
    const stars = g.rating ? ` (${g.rating}★)` : "";
    const where = g.establishment ? ` · ${g.establishment}` : "";
    for (const { token: to, lang } of devices) {
      const tx = TEXTS[pushLang(lang)];
      const title = g.count === 1 ? tx.one : tx.many(g.count);
      const body = g.count === 1 ? tx.oneBody(g.author || tx.someone, stars + where) : tx.manyBody(g.count, where);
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
 * Marca e devolve, por conta, as avaliações que ainda não deram aviso: só das contas com telemóvel registado e só as que
 * continuam por responder (nem resposta da plataforma nem resposta publicada pela app). Marcar e ler no mesmo pedido
 * impede dois avisos quando duas passagens se cruzam.
 * As antigas (a primeira importação traz anos de avaliações) e as escritas à mão não são novidade para ninguém.
 */
export const CLAIM_NEW_REVIEWS_SQL = `
  WITH claimed AS (
    UPDATE reviews r SET notified_at = now()
      FROM establishments e
     WHERE e.id = r.establishment_id AND r.notified_at IS NULL
       AND r.created_at > now() - interval '3 days' AND coalesce(r.review_date, r.created_at) > now() - interval '3 days'
       AND r.external_id NOT LIKE 'manual:%' AND r.external_response_text IS NULL
       AND r.kind = 'avaliacao' -- RJ-16.2: a notificação diz «avaliações»; comentários não contam
       AND NOT EXISTS (SELECT 1 FROM responses s WHERE s.review_id = r.id AND s.is_published = true)
       AND EXISTS (SELECT 1 FROM push_tokens t WHERE t.user_id = e.user_id)
    RETURNING r.id, r.author_name, r.rating, e.user_id, e.id AS establishment_id, e.name
  )
  SELECT user_id AS "userId", COUNT(*)::int AS count, ARRAY_AGG(id) AS "reviewIds",
         MAX(id) AS "reviewId",
         (ARRAY_AGG(author_name ORDER BY id DESC))[1] AS author,
         (ARRAY_AGG(rating ORDER BY id DESC))[1] AS rating,
         CASE WHEN COUNT(DISTINCT establishment_id) = 1 THEN MIN(name) END AS establishment
    FROM claimed
   GROUP BY user_id`;

export type Ticket = { id: string; token: string };
/** Só os aceites têm número: é com ele que depois se pergunta se a notificação foi entregue. */
export function acceptedTickets(messages: PushMessage[], tickets: any[]): Ticket[] {
  return tickets.flatMap((t, i) => (t?.status === "ok" && typeof t.id === "string" && messages[i] ? [{ id: t.id, token: messages[i].to }] : []));
}

export type Receipts = { delivered: string[]; gone: string[]; refused: { id: string; code: string }[] };
/** `gone`: a app foi desinstalada. `refused`: a Google ou a Apple recusou (ex.: MismatchSenderId, a chave é de outro projeto Firebase). */
export function readReceipts(data: any): Receipts {
  const out: Receipts = { delivered: [], gone: [], refused: [] };
  for (const [id, r] of Object.entries<any>(data && typeof data === "object" ? data : {})) {
    if (r?.status === "ok") out.delivered.push(id);
    else if (r?.details?.error === "DeviceNotRegistered") out.gone.push(id);
    else out.refused.push({ id, code: String(r?.details?.error || r?.message || "sem motivo").slice(0, 120) });
  }
  return out;
}
