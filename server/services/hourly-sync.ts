// Sincronização de hora a hora, das 8h às 22h (decisão de 22/12/2026): avaliações novas e aviso no telemóvel. A passagem
// da noite (api/cron/sync-reviews.ts) continua a ler tudo e a tratar do resto, incluindo as respostas automáticas.
import { sql } from "drizzle-orm";
import { db } from "../db.js";
import { closeRun, INTERRUPTED, step } from "../utils/scheduled-run.js";
import { retryOnce } from "../utils/timeout.js";
import { notifyHealth } from "./health-service.js";
import { checkPushReceipts, notifyNewReviews } from "./push-service.js";
import { reviewSyncService } from "./review-sync-service.js";

/**
 * Reserva a passagem. A Vercel pode entregar a mesma duas vezes, ou várias atrasadas de seguida: se houve uma há menos
 * de 20 minutos, esta não faz nada (null).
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

/** Segundos, a contar do início, para começar a ler ligações; cabe no `maxDuration` da função (vercel.json, tests/hora-a-hora.test.ts). */
export const HOURLY_DEADLINE = 120;

export async function runHourlySync(): Promise<{ ok: boolean; skipped?: true; error?: string | null; imported?: number }> {
  const started = Date.now();
  // A base de dados pode estar a acordar: tenta duas vezes. A Vercel não repete uma passagem que falhe.
  const runId = await retryOnce(reserveRun);
  if (runId === null) return { ok: true, skipped: true };

  const sync = await step("hourly sync", () => reviewSyncService.syncAllConnectedPlatforms({ deadline: started + HOURLY_DEADLINE * 1000, recent: true }));
  // As da passagem anterior: foram mesmo entregues?
  const receipts = await step("push receipts", checkPushReceipts);
  const push = await step("hourly push", () => notifyNewReviews());

  const error: string | null = sync.error ?? null;
  await closeRun(runId, "hourly_sync", {
    ok: !error, error, imported: sync.total ?? 0,
    // null = não se sabe (a sincronização falhou).
    pendingConnections: sync.pending ?? null, failedConnections: sync.failed ?? null,
    push, receipts, durationMs: Date.now() - started,
  });
  // Depois de fechar o registo, para esta passagem também contar.
  await step("health alerts", notifyHealth);
  return { ok: !error, error, imported: sync.total ?? 0 };
}
