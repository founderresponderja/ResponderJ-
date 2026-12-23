// RJ-11.4: envio das notificações de novas avaliações, depois de cada sincronização agendada.
import { pool } from "../db.js";
import { ACTIVE_MEMBER_SQL } from "./agency-membership.js";
import { withTimeout } from "../utils/timeout.js";
import { recordAppError } from "./error-tracking.js";
import { CLAIM_NEW_REVIEWS_SQL, EXPO_PUSH_URL, EXPO_RECEIPTS_URL, acceptedTickets, buildNewReviewMessages, chunk, deadTokens, pushLang, readReceipts, type DeviceToken, type NewReviewsGroup, type PushLang, type PushMessage, type Receipts, type Ticket } from "./push-logic.js";

/** `memberId`: o membro da equipa que usa este telemóvel (null = o dono da conta). */
export async function saveToken(userId: number, token: string, platform: string | null, lang: PushLang, memberId: number | null = null) {
  await pool.query(
    `INSERT INTO push_tokens (user_id, token, platform, lang, member_id) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (token) DO UPDATE SET user_id = EXCLUDED.user_id, platform = EXCLUDED.platform, lang = EXCLUDED.lang, member_id = EXCLUDED.member_id, last_seen_at = now()`,
    [userId, token, platform, lang, memberId],
  );
}

/** Telemóveis de várias contas. Os de membros que saíram ou estão suspensos ficam de fora. */
export async function tokensFor(userIds: number[]): Promise<{ user_id: number; token: string; lang: string }[]> {
  const { rows } = await pool.query(
    `SELECT t.user_id, t.token, t.lang FROM push_tokens t
      WHERE t.user_id = ANY($1::int[]) AND (t.member_id IS NULL OR ${ACTIVE_MEMBER_SQL("t.user_id", "t.member_id")})`, [userIds]);
  return rows as any[];
}

export async function removeToken(userId: number, token: string) {
  await pool.query("DELETE FROM push_tokens WHERE user_id = $1 AND token = $2", [userId, token]);
}

/** Avisa das avaliações novas por responder. Cada uma avisa uma só vez; se o envio falhar, fica para a passagem seguinte. */
export async function notifyNewReviews(): Promise<{ users: number; sent: number; removed: number }> {
  const groups = (await pool.query(CLAIM_NEW_REVIEWS_SQL)).rows as (NewReviewsGroup & { reviewIds: number[] })[];
  if (!groups.length) return { users: 0, sent: 0, removed: 0 };
  try {
    const tokensByUser = new Map<number, DeviceToken[]>();
    for (const r of await tokensFor(groups.map((g) => g.userId))) tokensByUser.set(r.user_id, [...(tokensByUser.get(r.user_id) || []), { token: r.token, lang: pushLang(r.lang) }]);
    const { sent, removed } = await sendPushMessages(buildNewReviewMessages(groups, tokensByUser));
    return { users: groups.length, sent, removed };
  } catch (error) {
    await pool.query("UPDATE reviews SET notified_at = NULL WHERE id = ANY($1::int[])", [groups.flatMap((g) => g.reviewIds)]);
    throw error;
  }
}

/**
 * Envia notificações pela Expo e apaga os tokens que já não existem. Usado também pelos lembretes do calendário do Social.
 * Só dá erro se nenhum lote (100 telemóveis) sair: repetir tudo por causa de um avisava os outros duas vezes.
 */
export async function sendPushMessages(messages: PushMessage[]): Promise<{ sent: number; removed: number; tickets: Ticket[] }> {
  const accepted: Ticket[] = [];
  let sent = 0, delivered = 0, failure: any;
  const dead: string[] = [];
  for (const batch of chunk(messages)) {
    try {
      const res = await withTimeout(fetch(EXPO_PUSH_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(batch),
      }), 10_000, "Expo push");
      const json: any = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(`Expo push ${res.status}: ${JSON.stringify(json).slice(0, 200)}`);
      delivered++;
      const tickets = Array.isArray(json?.data) ? json.data : [];
      sent += tickets.filter((t: any) => t?.status === "ok").length;
      dead.push(...deadTokens(batch, tickets));
      accepted.push(...acceptedTickets(batch, tickets));
      // Ex.: falta a chave do Firebase na Expo.
      const refused = tickets.find((t: any) => t?.status === "error" && t.details?.error !== "DeviceNotRegistered");
      if (refused) console.error("[push] refused by Expo:", refused.message);
    } catch (error: any) {
      failure = error;
      console.error("[push] batch failed:", error?.message);
    }
  }
  if (failure && !delivered) throw failure;
  if (dead.length) await pool.query("DELETE FROM push_tokens WHERE token = ANY($1::text[])", [dead]).catch((e) => console.error("[push] cleanup failed:", e?.message));
  if (accepted.length) {
    await pool.query("INSERT INTO push_receipts (ticket_id, token) SELECT * FROM unnest($1::text[], $2::text[]) ON CONFLICT DO NOTHING", [accepted.map((a) => a.id), accepted.map((a) => a.token)])
      .catch((e) => console.error("[push] receipts not saved:", e?.message));
  }
  return { sent, removed: dead.length, tickets: accepted };
}

const RECEIPT_TIMEOUT = 5000;
/**
 * Pergunta à Expo se as notificações foram entregues. Uma recusa da Google ou da Apple só se sabe aqui: o envio dá sempre «ok»
 * (23/12/2026: a primeira notificação verdadeira não chegou e nada o dizia). As recusas ficam em Erros técnicos.
 */
async function askReceipts(ids: string[]): Promise<Receipts> {
  const res = await withTimeout(fetch(EXPO_RECEIPTS_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ ids }),
  }), RECEIPT_TIMEOUT, "Expo receipts");
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Expo receipts ${res.status}`);
  const r = readReceipts(json?.data);
  if (r.gone.length) await pool.query("DELETE FROM push_tokens WHERE token IN (SELECT token FROM push_receipts WHERE ticket_id = ANY($1::text[]))", [r.gone]);
  const known = [...r.delivered, ...r.gone, ...r.refused.map((x) => x.id)];
  if (known.length) await pool.query("DELETE FROM push_receipts WHERE ticket_id = ANY($1::text[])", [known]);
  for (const code of new Set(r.refused.map((x) => x.code))) await recordAppError({ source: "server", kind: "push", message: `Notificações recusadas: ${code}` });
  return r;
}

/** Recibos por ler, de todas as contas (passagem de hora a hora): um pedido por passagem, para caber no tempo da função. */
export async function checkPushReceipts(): Promise<{ delivered: number; gone: number; refused: number }> {
  await pool.query("DELETE FROM push_receipts WHERE created_at < now() - interval '1 day'");
  const { rows } = await pool.query("SELECT ticket_id FROM push_receipts ORDER BY created_at LIMIT 300");
  if (!rows.length) return { delivered: 0, gone: 0, refused: 0 };
  const r = await askReceipts(rows.map((x: any) => x.ticket_id as string));
  return { delivered: r.delivered.length, gone: r.gone.length, refused: r.refused.length };
}

/** Quanto se espera por cada pergunta. O recibo costuma estar pronto em segundos. */
export const receiptWaits = [2000, 4000, 6000];
/** Algum telemóvel recebeu? Só diz que sim com um recibo de entrega. Na dúvida diz que não: antes um email a mais do que um aviso perdido. */
export async function anyDelivered(tickets: Ticket[]): Promise<boolean> {
  let waiting = tickets.map((x) => x.id);
  if (!waiting.length) return false;
  for (const ms of receiptWaits) {
    await new Promise((r) => setTimeout(r, ms));
    try {
      const r = await askReceipts(waiting);
      if (r.delivered.length) return true;
      const known = new Set([...r.gone, ...r.refused.map((x) => x.id)]);
      waiting = waiting.filter((id) => !known.has(id));
      if (!waiting.length) return false;
    } catch (e: any) {
      console.error("[push] receipts:", e?.message);
    }
  }
  return false;
}
