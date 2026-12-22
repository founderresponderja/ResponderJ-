// Agendamento diário (22/12/2026): os avisos com data marcada saem antes da sincronização e cada passo tem tempo,
// mesmo quando os anteriores gastam o deles todo. A sincronização não tinha limite: com vários clientes,
// passava dos 50 s e nesse dia já não saíam os avisos de prazo legal das reclamações nem as respostas automáticas.
import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
import { adminAuditLog, socialPlatformConnections } from "../shared/schema.ts";

const FUNCOES = ["runRetention", "processInactiveFreeAccounts", "notifyNewReviews", "sendComplaintDeadlineAlerts", "renewFreePlans",
  "sendScheduleReminders", "sendMonthlyConnectionTests", "sendLifecycleEmails", "runDueVisibilityTests", "sendWeeklyReports"];
const falsos = "data:text/javascript," + encodeURIComponent(`
const passo = (nome) => async (opts) => globalThis.passoFalso(nome, opts?.deadline);
${FUNCOES.map((f) => `export const ${f} = passo("${f}");`).join("\n")}
export const reviewSyncService = { syncAllConnectedPlatforms: passo("syncAllConnectedPlatforms") };
export const automationService = { processNewReviewsBatch: passo("processNewReviewsBatch") };`);
// Troca os serviços por passos falsos e a base de dados por uma em memória ("?real" pede o serviço verdadeiro).
register("data:text/javascript," + encodeURIComponent(`
export async function resolve(specifier, context, next) {
  const r = await next(specifier, context);
  if (r.url.endsWith("/server/db.ts")) return next(${JSON.stringify(new URL("./setup/fakes/db.ts", import.meta.url).href)}, context);
  return context.parentURL?.endsWith("/api/cron/sync-reviews.ts") && r.url.includes("/server/services/") ? { url: ${JSON.stringify(falsos)}, shortCircuit: true } : r;
}
`), import.meta.url);

const { pg, criarTabela } = await import("./setup/fakes/db.ts");
const relogio = Date.now;
let avanco = 0; // ms a mais no relógio
before(async () => { await criarTabela(adminAuditLog); await criarTabela(socialPlatformConnections); Date.now = () => relogio() + avanco; });
after(async () => { Date.now = relogio; await pg.close(); });

test("cada passo tem tempo para trabalhar, mesmo no pior caso, e tudo acaba antes do limite da função", async () => {
  const limite = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8")).functions["api/cron/sync-reviews.ts"].maxDuration;
  const passos: { nome: string; inicio: number; prazo?: number }[] = [];
  const zero = Date.now();
  const seg = () => (Date.now() - zero) / 1000;
  // Pior caso: cada passo com prazo gasta-o até ao fim.
  (globalThis as any).passoFalso = async (nome: string, deadline?: number) => {
    const inicio = seg();
    const prazo = deadline === undefined ? undefined : (deadline - zero) / 1000;
    passos.push({ nome, inicio, prazo });
    if (prazo !== undefined && prazo > inicio) avanco += (prazo - inicio) * 1000;
    return nome === "syncAllConnectedPlatforms" ? { total: 3, pending: 2 } : { ok: true };
  };
  process.env.CRON_SECRET = "segredo-de-teste";
  const { default: handler } = await import("../api/cron/sync-reviews.ts");
  let resposta: any;
  const res: any = { status() { return res; }, json(corpo: any) { resposta = corpo; return res; } };
  await handler({ headers: { authorization: "Bearer segredo-de-teste" } } as any, res);

  assert.equal(resposta.ok, true);
  const ordem = passos.map((p) => p.nome);
  assert.deepEqual([...ordem].sort(), [...FUNCOES, "syncAllConnectedPlatforms", "processNewReviewsBatch"].sort());
  const sync = ordem.indexOf("syncAllConnectedPlatforms");
  for (const nome of ["sendComplaintDeadlineAlerts", "sendScheduleReminders"]) assert.ok(ordem.indexOf(nome) < sync, `${nome} sai antes da sincronização`);
  assert.ok(ordem.indexOf("processNewReviewsBatch") > sync, "as respostas automáticas usam o que a sincronização trouxe");
  for (const p of passos) {
    if (["runRetention", "notifyNewReviews", "renewFreePlans"].includes(p.nome)) continue; // passos rápidos, sem prazo
    assert.ok(p.prazo !== undefined, `${p.nome} tem de ter prazo`);
    const folga = p.nome === "runDueVisibilityTests" ? 45 : 0; // só começa um negócio se faltarem 45 s
    assert.ok(p.prazo - folga - p.inicio >= 9, `${p.nome} arranca aos ${Math.round(p.inicio)} s e pára aos ${p.prazo} s: sem tempo para trabalhar`);
  }
  assert.ok(Math.max(...passos.map((p) => p.prazo ?? 0)) <= limite - 10, "o último prazo deixa folga antes de a Vercel cortar");
  const { rows } = await pg.query<any>("SELECT details FROM admin_audit_log");
  assert.equal(rows[0].details.imported, 3);
  assert.equal(rows[0].details.pendingConnections, 2);
});

test("sincronização: começa pela ligação há mais tempo à espera e pára no prazo", async () => {
  await pg.exec(`INSERT INTO social_platform_connections (id, user_external_id, establishment_id, platform, status, last_sync_at) VALUES
    (1, 'a', 1, 'google', 'connected', '2026-12-22T03:00:00Z'), (2, 'b', 2, 'google', 'connected', NULL),
    (3, 'c', 3, 'facebook', 'connected', '2026-12-20T03:00:00Z'), (4, 'd', 4, 'google', 'expired', NULL);`);
  const { reviewSyncService } = await import(new URL("../server/services/review-sync-service.ts?real", import.meta.url).href);
  const vistas: number[] = [];
  reviewSyncService.syncConnections = async (rows: any[]) => { vistas.push(...rows.map((r) => r.id)); avanco += 40_000; return { total: 1 }; };
  assert.deepEqual(await reviewSyncService.syncAllConnectedPlatforms({ deadline: Date.now() + 60_000 }), { total: 2, pending: 1 });
  assert.deepEqual(vistas, [2, 3]); // a 1 é a mais recente: fica para a noite seguinte
  assert.deepEqual(await reviewSyncService.syncAllConnectedPlatforms(), { total: 3, pending: 0 }); // sem prazo, faz todas
});
