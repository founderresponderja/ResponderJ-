import type { Request, Response } from "express";
import { timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "../../server/db.js";
import { adminAuditLog } from "../../shared/schema.js";
import { reviewSyncService } from "../../server/services/review-sync-service.js";
import { isReportDay } from "../../server/services/weekly-report-logic.js";

/**
 * Agendamento diário (vercel.json → crons, 03:00 UTC): avisos com data marcada, sincronização das reviews de todas as
 * ligações, regras de respostas automáticas (RJ-3.4) e emails.
 * Prazos (22/12/2026): contam do início, pela ordem dos passos, e cabem nos 300 s da função (vercel.json). O prazo é a hora
 * a partir da qual o passo não começa mais nada; o que já começou ainda acaba. O que não couber fica para a noite seguinte.
 * tests/agendamento-diario.test.ts confirma que cada passo tem tempo mesmo quando os outros gastam o deles todo.
 * RJ-3.5: comparação do segredo em tempo constante e registo de cada execução em admin_audit_log
 * (ação "cron_sync"), visível no backoffice → Sincronizações.
 */
function secretMatches(provided: string, expected: string): boolean {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Corre um passo. Se falhar, o erro fica registado e os seguintes continuam. */
async function step(name: string, run: () => Promise<any>): Promise<any> {
  try {
    return await run();
  } catch (err: any) {
    console.error(`[cron] ${name} failed:`, err?.message);
    return { error: err?.message || `${name} failed` };
  }
}

/** Abre o registo da execução. É o que fica no backoffice se a Vercel cortar a função a meio. */
async function openRun(): Promise<number | null> {
  const row = await step("open run record", async () => (await db.insert(adminAuditLog)
    .values({ actorUserId: null, action: "cron_sync", details: { ok: false, error: "A execução foi interrompida antes do fim." } })
    .returning({ id: adminAuditLog.id }))[0]);
  return row.id ?? null;
}

async function closeRun(id: number | null, details: Record<string, any>) {
  await step("record run", async () => id === null
    ? await db.insert(adminAuditLog).values({ actorUserId: null, action: "cron_sync", details })
    : await db.update(adminAuditLog).set({ details }).where(eq(adminAuditLog.id, id)));
}

export default async function handler(req: Request, res: Response) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = String(req.headers.authorization || "");
  const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";

  if (!cronSecret) {
    console.error("[cron] CRON_SECRET not configured; sync skipped");
    return res.status(503).json({ error: "Cron not configured." });
  }
  if (!secretMatches(bearerToken, cronSecret)) {
    console.warn("[cron] unauthorized sync-reviews call");
    return res.status(401).json({ error: "Unauthorized cron call." });
  }

  const started = Date.now();
  const now = new Date(started);
  const at = (seconds: number) => started + seconds * 1000;
  // Relatório semanal: segunda, com repescagem à terça. Nas outras noites esse tempo vai para a sincronização.
  const reportNight = isReportDay(now);
  const extra = reportNight ? 0 : 20;
  const runId = await openRun();

  // 1) Avisos com data marcada, antes de tudo o que pode demorar.
  // RJ-13.2: prazo das reclamações (15 dias úteis). Um dia falhado é um prazo legal em risco.
  const complaintDeadlines = await step("complaint alerts", async () =>
    (await import("../../server/services/complaint-service.js")).sendComplaintDeadlineAlerts({ deadline: at(45) }));
  // Calendário do Social: lembrete na manhã do dia das publicações agendadas.
  const socialSchedule = await step("social schedule reminders", async () =>
    (await import("../../server/services/social-schedule-service.js")).sendScheduleReminders({ deadline: at(60) }));

  // 2) RJ-7.3: apagar o que passou do prazo de conservação (rápido; não apaga contas) e tratar as contas gratuitas
  // inativas: aviso por email 30 dias antes dos 12 meses; depois, apagamento.
  const retention = await step("retention", async () => (await import("../../server/services/retention.js")).runRetention(now));
  const inactiveAccounts = await step("inactive accounts", async () =>
    (await import("../../server/services/inactive-accounts.js")).processInactiveFreeAccounts({ now, deadline: at(75) }));

  // 3) Sincronização e, logo a seguir, o que depende dela.
  const sync = await step("sync-reviews", () => reviewSyncService.syncAllConnectedPlatforms({ deadline: at(140 + extra) }));
  const error: string | null = sync.error ?? null;
  if (!error) console.log(`[cron] sync-reviews: ${sync.total} new reviews, ${sync.pending} connections left for tomorrow, ${sync.failed} failed, ${Date.now() - started}ms`);
  // RJ-3.4: respostas automáticas (plano Pro e Agência).
  const automation = await step("automation", async () =>
    (await import("../../server/services/automation-service.js")).automationService.processNewReviewsBatch({ deadline: at(170 + extra) }));
  // RJ-11.4: notificação no telemóvel das avaliações novas desta execução que ficaram por responder
  // (as respondidas pelas regras automáticas não contam).
  const push = await step("push", async () => (await import("../../server/services/push-service.js")).notifyNewReviews(now));

  // 4) Planos e emails.
  // RJ-13.7: plano Gratuito — renova as 15 respostas do mês e passa ao Gratuito quem ficou sem plano.
  const freePlans = await step("free plan renewal", async () => (await import("../../server/services/free-plan-renewal.js")).renewFreePlans());
  // Reclamações (08/12/2026): teste mensal da regra de reencaminhamento no email de cada negócio.
  const complaintTests = await step("complaint tests", async () =>
    (await import("../../server/services/complaint-service.js")).sendMonthlyConnectionTests({ deadline: at(185 + extra) }));
  // RJ-3.3: emails de ciclo de vida (poucos créditos, plano a terminar).
  const lifecycle = await step("lifecycle emails", async () =>
    (await import("../../server/services/lifecycle-emails.js")).sendLifecycleEmails({ deadline: at(200 + extra) }));
  // Lembretes do Social que não couberam na primeira passagem: amanhã já não serviam. Os que saíram não se repetem.
  const socialScheduleLate = await step("late social reminders", async () =>
    (await import("../../server/services/social-schedule-service.js")).sendScheduleReminders({ deadline: at(210 + extra) }));
  // RJ-13.5: relatório semanal. Só tem duas noites.
  const weeklyReports = reportNight ? await step("weekly reports", async () =>
    (await import("../../server/services/weekly-report.js")).sendWeeklyReports({ deadline: at(250) })) : null;
  // RJ-16.4: teste mensal da Visibilidade na IA (só os negócios ainda sem teste neste mês). Qualquer noite do mês serve.
  const aiVisibility = reportNight ? null : await step("ai visibility", async () =>
    (await import("../../server/services/ai-visibility-service.js")).runDueVisibilityTests({ deadline: at(285), now }));

  await closeRun(runId, {
    ok: !error, error, imported: sync.total ?? 0,
    // null = não se sabe (a sincronização falhou).
    pendingConnections: sync.pending ?? null, failedConnections: sync.failed ?? null,
    automation, push, lifecycle, retention, inactiveAccounts, complaintDeadlines, complaintTests,
    socialSchedule, socialScheduleLate, freePlans, aiVisibility, weeklyReports, durationMs: Date.now() - started,
  });

  if (error) return res.status(500).json({ ok: false, error });
  return res.json({ ok: true, imported: sync.total, automation, lifecycle });
}
