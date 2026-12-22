// RJ-11.4: envio das notificações de novas avaliações, depois de cada sincronização agendada.
import { pool } from "../db.js";
import { ACTIVE_MEMBER_SQL } from "./agency-membership.js";
import { withTimeout } from "../utils/timeout.js";
import { CLAIM_NEW_REVIEWS_SQL, EXPO_PUSH_URL, buildNewReviewMessages, chunk, deadTokens, pushLang, type DeviceToken, type NewReviewsGroup, type PushLang, type PushMessage } from "./push-logic.js";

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
export async function sendPushMessages(messages: PushMessage[]): Promise<{ sent: number; removed: number }> {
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
  return { sent, removed: dead.length };
}
