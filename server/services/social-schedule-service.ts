// Calendário do Social: lembrete na manhã do dia de cada publicação agendada (email e notificação na app).
// Corre no agendamento diário (api/cron/sync-reviews.ts, 03:00 UTC). Cada lembrete sai uma vez:
// o UPDATE … WHERE reminded_at IS NULL … RETURNING reserva-o antes de enviar.
import { and, eq, gte, isNull, lt } from "drizzle-orm";
import { db, pool } from "../db.js";
import { socialScheduledPosts, users } from "../../shared/schema.js";
import { reminderContent, reminderDue, type SchedulePlatform } from "../../shared/social-schedule.js";
import { sendMail } from "./mailer.js";
import { pushLang, type PushMessage } from "./push-logic.js";
import { sendPushMessages } from "./push-service.js";

export async function sendScheduleReminders(opts: { deadline: number; now?: Date }) {
  const now = opts.now ?? new Date();
  const baseUrl = process.env.APP_BASE_URL || "https://www.responderja.pt";
  const stats = { checked: 0, reminded: 0, emailFailed: 0, pushSent: 0 };
  // Janela larga (±36 h) e depois o dia de Lisboa decide (reminderDue): o servidor corre em UTC.
  const rows = await db.select({ post: socialScheduledPosts, email: users.email })
    .from(socialScheduledPosts)
    .innerJoin(users, eq(socialScheduledPosts.userId, users.id))
    .where(and(eq(socialScheduledPosts.status, "agendado"), isNull(socialScheduledPosts.remindedAt),
      gte(socialScheduledPosts.scheduledFor, new Date(now.getTime() - 36 * 3_600_000)),
      lt(socialScheduledPosts.scheduledFor, new Date(now.getTime() + 36 * 3_600_000))))
    .limit(500);

  const pushes: PushMessage[] = [];
  for (const { post, email } of rows) {
    if (Date.now() > opts.deadline) break;
    stats.checked++;
    if (!reminderDue(post, now)) continue;
    const [claimed] = await db.update(socialScheduledPosts).set({ remindedAt: new Date() })
      .where(and(eq(socialScheduledPosts.id, post.id), isNull(socialScheduledPosts.remindedAt)))
      .returning({ id: socialScheduledPosts.id });
    if (!claimed) continue; // outro agendamento já o reservou
    stats.reminded++;
    const c = reminderContent({ platform: post.platform as SchedulePlatform, text: post.text, scheduledFor: post.scheduledFor, lang: post.lang }, baseUrl);
    if (email) {
      const r = await sendMail({ to: email, subject: c.subject, text: c.emailText, idempotencyKey: `social-schedule-${post.id}` });
      if (!r.ok) stats.emailFailed++;
    }
    const { rows: tokens } = await pool.query("SELECT token, lang FROM push_tokens WHERE user_id = $1", [post.userId]);
    for (const tk of tokens as { token: string; lang: string }[]) {
      // A notificação segue a língua do telemóvel; o resto do lembrete, a do agendamento.
      const t = reminderContent({ platform: post.platform as SchedulePlatform, text: post.text, scheduledFor: post.scheduledFor, lang: pushLang(tk.lang) }, baseUrl);
      pushes.push({ to: tk.token, title: t.title, body: t.body, sound: "default", channelId: "avaliacoes", data: { screen: "social", scheduleId: post.id } });
    }
  }
  if (pushes.length) stats.pushSent = (await sendPushMessages(pushes)).sent;
  return stats;
}
