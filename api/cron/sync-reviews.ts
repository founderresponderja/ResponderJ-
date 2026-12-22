import type { Request, Response } from "express";
import { timingSafeEqual } from "node:crypto";
import { reviewSyncService } from "../../server/services/review-sync-service.js";

/**
 * Agendamento diário (vercel.json → crons, 03:00 UTC): sincroniza as reviews de todas as ligações
 * e corre as regras de respostas automáticas (RJ-3.4).
 * RJ-7.3: antes de tudo, apaga os dados que já passaram do prazo de conservação e trata as contas
 * gratuitas inativas (aviso por email 30 dias antes; apagamento aos 12 meses).
 * Prazos (22/12/2026): contam do início, pela ordem dos passos, e cabem nos 300 s da função (vercel.json). O que não
 * couber fica para a noite seguinte. O teste tests/agendamento-diario.test.ts confirma que todos têm tempo no pior caso.
 * RJ-3.5: comparação do segredo em tempo constante e registo de cada execução em admin_audit_log
 * (ação "cron_sync"), visível no backoffice → Sincronizações.
 */
function secretMatches(provided: string, expected: string): boolean {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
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

  // RJ-7.3: apagar primeiro o que já passou do prazo de conservação (rápido; não apaga contas).
  let retention: any = null;
  try {
    const { runRetention } = await import("../../server/services/retention.js");
    retention = await runRetention(new Date(started));
  } catch (err: any) {
    retention = { error: err?.message || "retention failed" };
    console.error("[cron] retention failed:", retention.error);
  }

  // RJ-7.3: contas gratuitas inativas: aviso 30 dias antes dos 12 meses; depois, apagamento.
  let inactiveAccounts: any = null;
  try {
    const { processInactiveFreeAccounts } = await import("../../server/services/inactive-accounts.js");
    inactiveAccounts = await processInactiveFreeAccounts({ now: new Date(started), deadline: started + 15000 });
  } catch (err: any) {
    inactiveAccounts = { error: err?.message || "inactive accounts failed" };
    console.error("[cron] inactive accounts failed:", inactiveAccounts.error);
  }

  // RJ-13.2: avisos de prazo das reclamações (15 dias úteis). Antes da sincronização, que pode ser longa: um dia falhado é um prazo legal em risco.
  let complaintDeadlines: any = null;
  try {
    const { sendComplaintDeadlineAlerts } = await import("../../server/services/complaint-service.js");
    complaintDeadlines = await sendComplaintDeadlineAlerts({ deadline: started + 45000 });
  } catch (err: any) {
    complaintDeadlines = { error: err?.message || "complaint alerts failed" };
    console.error("[cron] complaint alerts failed:", complaintDeadlines.error);
  }

  // Calendário do Social (21/12/2026): lembrete na manhã do dia das publicações agendadas.
  let socialSchedule: any = null;
  try {
    const { sendScheduleReminders } = await import("../../server/services/social-schedule-service.js");
    socialSchedule = await sendScheduleReminders({ deadline: started + 60000 }); // antes da sincronização: o lembrete é para hoje
  } catch (err: any) {
    socialSchedule = { error: err?.message || "social schedule reminders failed" };
    console.error("[cron] social schedule reminders failed:", socialSchedule.error);
  }

  let result: { total: number; pending: number } | null = null;
  let error: string | null = null;
  try {
    result = await reviewSyncService.syncAllConnectedPlatforms({ deadline: started + 140000 });
    console.log(`[cron] sync-reviews completed: ${result.total} new reviews, ${result.pending} connections left for tomorrow, in ${Date.now() - started}ms`);
  } catch (err: any) {
    error = err?.message || "Sync failed";
    console.error("[cron] sync-reviews failed:", error);
  }

  // RJ-3.4: respostas automáticas (plano Pro e Agência) logo a seguir à sincronização.
  let automation: any = null;
  try {
    const { automationService } = await import("../../server/services/automation-service.js");
    automation = await automationService.processNewReviewsBatch({ deadline: started + 170000 });
  } catch (err: any) {
    automation = { error: err?.message || "automation failed" };
    console.error("[cron] automation failed:", automation.error);
  }

  // RJ-11.4: notificação no telemóvel das avaliações novas desta execução que ficaram por responder
  // (as respondidas pelas regras automáticas não contam).
  let push: any = null;
  try {
    const { notifyNewReviews } = await import("../../server/services/push-service.js");
    push = await notifyNewReviews(new Date(started));
  } catch (err: any) {
    push = { error: err?.message || "push failed" };
    console.error("[cron] push failed:", push.error);
  }

  // RJ-13.7: plano Gratuito — renova as 15 respostas do mês e passa ao Gratuito quem ficou sem plano.
  let freePlans: any = null;
  try {
    const { renewFreePlans } = await import("../../server/services/free-plan-renewal.js");
    freePlans = await renewFreePlans();
  } catch (err: any) {
    freePlans = { error: err?.message || "free plan renewal failed" };
    console.error("[cron] free plan renewal failed:", freePlans.error);
  }

  // Reclamações (08/12/2026): teste mensal da regra de reencaminhamento no email de cada negócio.
  let complaintTests: any = null;
  try {
    const { sendMonthlyConnectionTests } = await import("../../server/services/complaint-service.js");
    complaintTests = await sendMonthlyConnectionTests({ deadline: started + 185000 });
  } catch (err: any) {
    complaintTests = { error: err?.message || "complaint tests failed" };
    console.error("[cron] complaint tests failed:", complaintTests.error);
  }

  // RJ-3.3: emails de ciclo de vida (teste a acabar/acabado, poucos créditos).
  let lifecycle: any = null;
  try {
    const { sendLifecycleEmails } = await import("../../server/services/lifecycle-emails.js");
    lifecycle = await sendLifecycleEmails({ deadline: started + 200000 });
  } catch (err: any) {
    lifecycle = { error: err?.message || "lifecycle failed" };
    console.error("[cron] lifecycle emails failed:", lifecycle.error);
  }

  // RJ-13.5: relatório semanal (segunda, com repescagem à terça). Só tem estas duas noites: vai antes da visibilidade na IA.
  let weeklyReports: any = null;
  try {
    const { sendWeeklyReports } = await import("../../server/services/weekly-report.js");
    weeklyReports = await sendWeeklyReports({ deadline: started + 230000 });
  } catch (err: any) {
    weeklyReports = { error: err?.message || "weekly reports failed" };
    console.error("[cron] weekly reports failed:", weeklyReports.error);
  }

  // RJ-16.4: teste mensal da Visibilidade na IA (só os negócios ainda sem teste neste mês; o resto fica para a noite seguinte). No fim: qualquer noite do mês serve.
  let aiVisibility: any = null;
  try {
    const { runDueVisibilityTests } = await import("../../server/services/ai-visibility-service.js");
    aiVisibility = await runDueVisibilityTests({ deadline: started + 285000, now: new Date(started) });
  } catch (err: any) {
    aiVisibility = { error: err?.message || "ai visibility failed" };
    console.error("[cron] ai visibility failed:", aiVisibility.error);
  }

  try {
    const { db } = await import("../../server/db.js");
    const { adminAuditLog } = await import("../../shared/schema.js");
    await db.insert(adminAuditLog).values({
      actorUserId: null,
      action: "cron_sync",
      details: { ok: !error, imported: result?.total ?? 0, pendingConnections: result?.pending ?? 0, error, automation, push, lifecycle, retention, inactiveAccounts, complaintDeadlines, complaintTests, socialSchedule, freePlans, aiVisibility, weeklyReports, durationMs: Date.now() - started },
    });
  } catch (logErr: any) {
    console.error("[cron] could not record run:", logErr?.message);
  }

  if (error) return res.status(500).json({ ok: false, error });
  return res.json({ ok: true, imported: result!.total, automation, lifecycle });
}
