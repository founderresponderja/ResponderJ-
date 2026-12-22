// RJ-11.4: envio das notificações de novas avaliações, depois da sincronização diária.
import { pool } from "../db.js";
import { ACTIVE_MEMBER_SQL } from "./agency-membership.js";
import { withTimeout } from "../utils/timeout.js";
import { EXPO_PUSH_URL, NEW_REVIEWS_SQL, buildNewReviewMessages, chunk, deadTokens, pushLang, type DeviceToken, type NewReviewsGroup, type PushLang, type PushMessage } from "./push-logic.js";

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

async function newReviewGroups(since: Date): Promise<NewReviewsGroup[]> {
  const { rows } = await pool.query(NEW_REVIEWS_SQL, [since]);
  return rows as NewReviewsGroup[];
}

export async function notifyNewReviews(since: Date): Promise<{ users: number; sent: number; removed: number }> {
  const groups = await newReviewGroups(since);
  if (!groups.length) return { users: 0, sent: 0, removed: 0 };
  const tokensByUser = new Map<number, DeviceToken[]>();
  for (const r of await tokensFor(groups.map((g) => g.userId))) tokensByUser.set(r.user_id, [...(tokensByUser.get(r.user_id) || []), { token: r.token, lang: pushLang(r.lang) }]);
  const messages = buildNewReviewMessages(groups, tokensByUser);
  const { sent, removed } = await sendPushMessages(messages);
  return { users: groups.length, sent, removed };
}

/** Envia notificações pela Expo e apaga os tokens que já não existem. Usado também pelos lembretes do calendário do Social. */
export async function sendPushMessages(messages: PushMessage[]): Promise<{ sent: number; removed: number }> {
  let sent = 0;
  const dead: string[] = [];
  for (const batch of chunk(messages)) {
    const res = await withTimeout(fetch(EXPO_PUSH_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(batch),
    }), 10_000, "Expo push");
    const json: any = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`Expo push ${res.status}: ${JSON.stringify(json).slice(0, 200)}`);
    const tickets = Array.isArray(json?.data) ? json.data : [];
    sent += tickets.filter((t: any) => t?.status === "ok").length;
    dead.push(...deadTokens(batch, tickets));
  }
  if (dead.length) await pool.query("DELETE FROM push_tokens WHERE token = ANY($1::text[])", [dead]);
  return { sent, removed: dead.length };
}
