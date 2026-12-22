// Sincronização de hora a hora, das 8h às 22h (decisão de 22/12/2026): avaliações novas, regras automáticas e aviso no
// telemóvel. A passagem da noite (api/cron/sync-reviews.ts) continua a ler tudo e a tratar do resto.
import { sql } from "drizzle-orm";
import { db } from "../db.js";
import { closeRun, INTERRUPTED, step } from "../utils/scheduled-run.js";
import { automationService } from "./automation-service.js";
import { notifyNewReviews } from "./push-service.js";
import { reviewSyncService } from "./review-sync-service.js";

/**
 * Reserva a passagem. A Vercel pode entregar a mesma duas vezes, ou várias atrasadas de seguida: se houve uma há menos
 * de 20 minutos, esta não faz nada (null). Sem isto, duas ao mesmo tempo pagavam a mesma resposta à IA a dobrar.
 */
async function reserveRun(): Promise<number | null> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('hourly_sync'))`);
    const { rows } = await tx.execute(sql`
      INSERT INTO admin_audit_log (action, details)
      SELECT 'hourly_sync', ${JSON.stringify(INTERRUPTED)}::jsonb
       WHERE NOT EXISTS (SELECT 1 FROM admin_audit_log WHERE action = 'hourly_sync' AND created_at > now() - interval '20 minutes')
      RETURNING id`);
    return rows.length ? Number((rows[0] as any).id) : null;
  });
}

/** Prazos em segundos, a contar do início; cabem no `maxDuration` da função (vercel.json, tests/hora-a-hora.test.ts). */
export const HOURLY_DEADLINES = { sync: 80, automation: 120 };

export async function runHourlySync(): Promise<{ ok: boolean; skipped?: true; error?: string | null; imported?: number }> {
  const started = Date.now();
  const at = (seconds: number) => started + seconds * 1000;
  const runId = await reserveRun();
  if (runId === null) return { ok: true, skipped: true };

  const sync = await step("hourly sync", () => reviewSyncService.syncAllConnectedPlatforms({ deadline: at(HOURLY_DEADLINES.sync), recent: true }));
  const automation = await step("hourly automation", () => automationService.processNewReviewsBatch({ deadline: at(HOURLY_DEADLINES.automation) }));
  const push = await step("hourly push", () => notifyNewReviews());

  const error: string | null = sync.error ?? null;
  await closeRun(runId, "hourly_sync", {
    ok: !error, error, imported: sync.total ?? 0,
    // null = não se sabe (a sincronização falhou).
    pendingConnections: sync.pending ?? null, failedConnections: sync.failed ?? null,
    automation, push, durationMs: Date.now() - started,
  });
  return { ok: !error, error, imported: sync.total ?? 0 };
}
