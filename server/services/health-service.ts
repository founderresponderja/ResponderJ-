// Saúde da app: o que o separador «Saúde» mostra e os avisos à administração (problemas novos e bugs reportados).
import { pool } from "../db.js";
import { spendDaily } from "./daily-limits.js";
import { LATE_HOURS, bugNotice, connectionFailing, groupErrors, healthNotice, lastSyncOf, noticeMessages, problemsOf, runHealth, stillRunning, type ConnectionRow, type ErrorRow } from "./health-logic.js";
import { alertOperators } from "./operator-alert.js";
import { pushLang } from "./push-logic.js";
import { sendPushMessages } from "./push-service.js";

export async function readHealth(now = Date.now()) {
  const [runs, connections, errors] = await Promise.all([
    pool.query(`SELECT action, created_at AS "createdAt", details FROM admin_audit_log
                 WHERE action IN ('hourly_sync', 'cron_sync') AND created_at > now() - interval '7 days' ORDER BY created_at DESC LIMIT 200`),
    pool.query(`SELECT c.id, c.platform, c.status, c.last_sync_at AS "lastSyncAt", c.meta, u.email
                  FROM social_platform_connections c JOIN users u ON u.id = c.user_id
                 WHERE c.status <> 'disconnected' AND coalesce(c.meta->>'mode', '') <> 'sandbox' AND NOT coalesce(u.is_sandbox, false) ORDER BY c.last_sync_at`),
    pool.query("SELECT source, message, path, count, last_seen FROM app_errors WHERE resolved_at IS NULL ORDER BY last_seen DESC LIMIT 500"),
  ]);
  const last = (action: string) => runs.rows.find((r: any) => r.action === action && !stillRunning(r, now));
  const all = connections.rows as ConnectionRow[];
  const failing = all.filter(connectionFailing);
  const base = {
    hourly: runHealth(last("hourly_sync"), LATE_HOURS.hourly, now),
    nightly: runHealth(last("cron_sync"), LATE_HOURS.nightly, now),
    errors: groupErrors(errors.rows as ErrorRow[]),
  };
  const problems = problemsOf({ ...base, failing });
  return {
    problems,
    view: {
      ...base, at: new Date(now).toISOString(), problems: problems.length,
      connections: {
        ok: all.length - failing.length,
        platforms: [...new Set(all.filter((c) => !connectionFailing(c)).map((c) => c.platform))],
        failing: failing.map((c) => ({ id: c.id, platform: c.platform, email: c.email, expired: c.status === "expired", lastSyncAt: c.lastSyncAt, error: lastSyncOf(c.meta)?.error ?? null })),
      },
    },
  };
}

const OPERATOR_TOKENS_SQL = `SELECT t.token, t.lang FROM push_tokens t JOIN users u ON u.id = t.user_id
  WHERE (u.is_admin = true OR u.is_super_admin = true) AND u.is_active = true AND NOT coalesce(u.is_sandbox, false) AND t.member_id IS NULL`;

/** Para os telemóveis da administração. Se nenhum receber, vai por email (no máximo um por dia e por assunto). */
async function tellOperators(notice: ReturnType<typeof bugNotice>, emailKey: string): Promise<{ sent: number; email?: true }> {
  const devices = (await pool.query(OPERATOR_TOKENS_SQL)).rows.map((r: any) => ({ token: r.token, lang: pushLang(r.lang) }));
  const { sent } = await sendPushMessages(noticeMessages(notice, devices)).catch((e: any) => {
    console.error("[saude] notificação não saiu:", e?.message);
    return { sent: 0 };
  });
  if (sent) return { sent };
  await alertOperators(emailKey, notice.title.pt, `${notice.body.pt}\n\nVeja em https://www.responderja.pt/admin ou na app, com a conta de administração.`);
  return { sent: 0, email: true };
}

/** Avisa dos problemas que ainda não tinham sido avisados. Um problema que dura não volta a avisar; se passar e voltar, sim. */
export async function notifyHealth(opts: { onlyIfHourlyStopped?: boolean } = {}): Promise<{ problems: number; new: number; sent?: number }> {
  const { problems, view } = await readHealth();
  if (opts.onlyIfHourlyStopped && view.hourly.ok) return { problems: problems.length, new: 0 };
  const keys = problems.map((p) => p.key);
  await pool.query("DELETE FROM operator_alerts WHERE key <> ALL($1::text[])", [keys]);
  if (!keys.length) return { problems: 0, new: 0 };
  const { rows } = await pool.query("INSERT INTO operator_alerts (key) SELECT unnest($1::text[]) ON CONFLICT DO NOTHING RETURNING key", [keys]);
  const fresh = problems.filter((p) => rows.some((r: any) => r.key === p.key));
  if (!fresh.length) return { problems: keys.length, new: 0 };
  // Teto por dia: uma avalanche de erros diferentes não pode fazer tocar o telemóvel sem parar. Ficam todos no separador.
  if (!(await spendDaily([{ key: "avisos-saude", max: 20 }])).ok) return { problems: keys.length, new: fresh.length, sent: 0 };
  return { problems: keys.length, new: fresh.length, ...(await tellOperators(healthNotice(fresh), `saude:${fresh[0].key}`)) };
}

/** Avisa de um bug acabado de reportar. Nunca falha: o reporte já está guardado. */
export async function notifyBug(inc: { id: number; severity: string; category: string }): Promise<void> {
  try {
    if ((await spendDaily([{ key: "avisos-bugs", max: 40 }])).ok) await tellOperators(bugNotice(inc), `bug:${inc.id}`);
  } catch (error: any) {
    console.error("[bugs] aviso não saiu:", error?.message);
  }
}
