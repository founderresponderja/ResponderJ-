// Execuções agendadas (a da noite e a de hora a hora): passos que não se deitam abaixo uns aos outros e registo em
// admin_audit_log, visível no backoffice → Sincronizações.
import { eq, sql } from "drizzle-orm";
import { db } from "../db.js";
import { INTERRUPTED_MESSAGE } from "../../shared/scheduled-messages.js";
import { adminAuditLog } from "../../shared/schema.js";

export type ScheduledAction = "cron_sync" | "hourly_sync";
/** O que fica no registo se a Vercel cortar a função a meio. */
export const INTERRUPTED = { ok: false, error: INTERRUPTED_MESSAGE };

/** Corre um passo. Se falhar, o erro fica registado e os seguintes continuam. */
export async function step(name: string, run: () => Promise<any>): Promise<any> {
  try {
    return await run();
  } catch (err: any) {
    console.error(`[cron] ${name} failed:`, err?.message);
    return { error: err?.message || `${name} failed` };
  }
}

export async function openRun(action: ScheduledAction): Promise<number | null> {
  const row = await step("open run record", async () => (await db.insert(adminAuditLog)
    .values({ actorUserId: null, action, details: INTERRUPTED })
    .returning({ id: adminAuditLog.id }))[0]);
  return row.id ?? null;
}

export async function closeRun(id: number | null, action: ScheduledAction, details: Record<string, any>) {
  await step("record run", async () => id === null
    ? await db.insert(adminAuditLog).values({ actorUserId: null, action, details })
    : await db.update(adminAuditLog).set({ details }).where(eq(adminAuditLog.id, id)));
}

/** Nas últimas 24 horas, alguma sincronização de hora a hora chegou ao fim e enviou os avisos? As cortadas a meio não contam. */
export async function hourlySyncAlive(): Promise<boolean> {
  const { rows } = await db.execute(sql`
    SELECT 1 FROM admin_audit_log
     WHERE action = 'hourly_sync' AND created_at > now() - interval '24 hours' AND details->'push'->>'sent' IS NOT NULL LIMIT 1`);
  return rows.length > 0;
}
