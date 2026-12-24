// Saúde da app: o que o separador «Saúde» mostra e os avisos à administração (problemas novos e bugs reportados).
import { pool } from "../db.js";
import { giveBack, limitKeyFor, spendDaily } from "./daily-limits.js";
import { LATE_HOURS, bugNotice, connectionFailing, groupErrors, healthNotice, lastSyncOf, noticeMessages, problemsOf, runHealth, stillRunning, type ConnectionRow, type ErrorRow } from "./health-logic.js";
import { alertOperators } from "./operator-alert.js";
import { pushLang } from "./push-logic.js";
import { anyDelivered, sendPushMessages } from "./push-service.js";

export async function readHealth(now = Date.now()) {
  const [runs, connections, errors] = await Promise.all([
    pool.query(`SELECT action, created_at AS "createdAt", details FROM admin_audit_log
                 WHERE action IN ('hourly_sync', 'cron_sync') AND created_at > now() - interval '7 days' ORDER BY created_at DESC LIMIT 200`),
    pool.query(`SELECT c.id, c.platform, c.status, c.last_sync_at AS "lastSyncAt", c.meta, u.email
                  FROM social_platform_connections c JOIN users u ON u.id = c.user_id
                 WHERE c.status <> 'disconnected' AND coalesce(c.meta->>'mode', '') <> 'sandbox' AND NOT coalesce(u.is_sandbox, false) ORDER BY c.last_sync_at`),
    // A CSP em observação não é uma avaria: vê-se na lista de erros técnicos, mas não avisa ninguém.
    pool.query("SELECT source, message, path, count, last_seen FROM app_errors WHERE resolved_at IS NULL AND kind <> 'csp' ORDER BY last_seen DESC LIMIT 500"),
  ]);
  const last = (action: string) => runs.rows.find((r: any) => r.action === action && !stillRunning(r, now));
  const all = connections.rows as ConnectionRow[];
  const failing = all.filter(connectionFailing);
  // Por acabar: falta escolher o local ou a página, por isso ainda não traz avaliações.
  const working = all.filter((c) => c.status === "connected" && !connectionFailing(c));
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
        ok: working.length,
        pending: all.length - failing.length - working.length,
        platforms: [...new Set(working.map((c) => c.platform))],
        failing: failing.map((c) => ({ id: c.id, platform: c.platform, email: c.email, expired: c.status === "expired", lastSyncAt: c.lastSyncAt, error: lastSyncOf(c.meta)?.error ?? null })),
      },
    },
  };
}

const OPERATOR_TOKENS_SQL = `SELECT t.token, t.lang FROM push_tokens t JOIN users u ON u.id = t.user_id
  WHERE (u.is_admin = true OR u.is_super_admin = true) AND u.is_active = true AND NOT coalesce(u.is_sandbox, false) AND t.member_id IS NULL`;

/** Para os telemóveis da administração. Se nenhum receber (recusado, ou sem recibo de entrega), vai por email. `told: false`: não chegou a ninguém. */
async function tellOperators(notice: ReturnType<typeof bugNotice>, emailKey: string): Promise<{ sent: number; told: boolean }> {
  const devices = (await pool.query(OPERATOR_TOKENS_SQL)).rows.map((r: any) => ({ token: r.token, lang: pushLang(r.lang) }));
  const { sent, tickets } = await sendPushMessages(noticeMessages(notice, devices)).catch((e: any) => {
    console.error("[saude] notificação não saiu:", e?.message);
    return { sent: 0, tickets: [] };
  });
  if (sent && (await anyDelivered(tickets))) return { sent, told: true };
  return { sent: 0, told: await alertOperators(emailKey, notice.title.pt, `${notice.body.pt}\n\nVeja em https://www.responderja.pt/admin ou na app, com a conta de administração.`, { retry: true }) };
}

/**
 * Avisa dos problemas que ainda não tinham sido avisados. Um problema que dura não volta a avisar; se passar e voltar, sim.
 * `onlyErrors`: erro novo a meio do dia ou da noite; os outros problemas esperam pela passagem de hora a hora.
 */
export async function notifyHealth(opts: { onlyIfHourlyStopped?: boolean; onlyErrors?: boolean } = {}): Promise<{ problems: number; new: number; sent?: number; told?: boolean }> {
  const { rows: [{ start }] } = await pool.query("SELECT now()::text AS start");
  const { problems: all, view } = await readHealth();
  if (opts.onlyIfHourlyStopped && view.hourly.ok) return { problems: all.length, new: 0 };
  // Só saem as que já cá estavam antes da leitura: outra verificação ao mesmo tempo pode ter avisado de um problema mais recente.
  await pool.query("DELETE FROM operator_alerts WHERE key <> ALL($1::text[]) AND created_at < $2::timestamptz", [all.map((p) => p.key), start]);
  const problems = opts.onlyErrors ? all.filter((p) => p.key.startsWith("erro:")) : all;
  if (!problems.length) return { problems: all.length, new: 0 };
  const { rows } = await pool.query("INSERT INTO operator_alerts (key) SELECT unnest($1::text[]) ON CONFLICT DO NOTHING RETURNING key", [problems.map((p) => p.key)]);
  const fresh = problems.filter((p) => rows.some((r: any) => r.key === p.key));
  if (!fresh.length) return { problems: all.length, new: 0 };
  // Teto por dia: uma avalanche de erros diferentes não pode fazer tocar o telemóvel sem parar. Ficam todos no separador.
  const limit = [{ key: "avisos-saude", max: 20 }];
  let result = { sent: 0, told: false };
  try {
    if ((await spendDaily(limit)).ok) {
      result = await tellOperators(healthNotice(fresh), `saude:${limitKeyFor(fresh.map((p) => p.key).join())}`);
      if (!result.told) await giveBack(limit);
    }
  } finally {
    // Não chegou a ninguém: fica por avisar, para a passagem seguinte tentar outra vez.
    if (!result.told) await pool.query("DELETE FROM operator_alerts WHERE key = ANY($1::text[])", [fresh.map((p) => p.key)]);
  }
  return { problems: all.length, new: fresh.length, ...result };
}

/** Avisa de um bug acabado de reportar. Nunca falha: o reporte já está guardado. */
export async function notifyBug(inc: { id: number; severity: string; category: string }): Promise<void> {
  try {
    if ((await spendDaily([{ key: "avisos-bugs", max: 40 }])).ok) await tellOperators(bugNotice(inc), `bug:${inc.id}`);
  } catch (error: any) {
    console.error("[bugs] aviso não saiu:", error?.message);
  }
}
