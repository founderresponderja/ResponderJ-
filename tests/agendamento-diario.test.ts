// Agendamento diário (22/12/2026): os avisos com data marcada saem antes da sincronização e cada passo tem tempo,
// mesmo quando os anteriores gastam o deles todo. A sincronização não tinha limite: com vários clientes,
// passava dos 50 s e nesse dia já não saíam os avisos de prazo legal das reclamações nem as respostas automáticas.
import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
import { adminAuditLog, establishments, responses, reviews, socialPlatformConnections, users } from "../shared/schema.ts";

const FUNCOES = ["runRetention", "sealOldData", "processInactiveFreeAccounts", "notifyNewReviews", "sendComplaintDeadlineAlerts", "renewFreePlans",
  "sendScheduleReminders", "sendMonthlyConnectionTests", "sendLifecycleEmails", "runDueVisibilityTests", "sendWeeklyReports"];
const falsos = "data:text/javascript," + encodeURIComponent(`
const passo = (nome) => async (opts) => globalThis.passoFalso(nome, opts?.deadline);
${FUNCOES.map((f) => `export const ${f} = passo("${f}");`).join("\n")}
export const reviewSyncService = { syncAllConnectedPlatforms: passo("syncAllConnectedPlatforms") };
export const automationService = { processNewReviewsBatch: passo("processNewReviewsBatch") };`);
const ia = "data:text/javascript," + encodeURIComponent(`export const aiResponseService = { generateWithFallback: async () => globalThis.iaFalsa() };`);
// Troca os serviços do agendamento por passos falsos, a base de dados por uma em memória e a IA por uma falsa
// ("?real" e os imports diretos deste ficheiro pedem o serviço verdadeiro).
register("data:text/javascript," + encodeURIComponent(`
export async function resolve(specifier, context, next) {
  const r = await next(specifier, context);
  if (r.url.endsWith("/server/db.ts")) return next(${JSON.stringify(new URL("./setup/fakes/db.ts", import.meta.url).href)}, context);
  if (r.url.endsWith("/services/ai-response-service.ts")) return { url: ${JSON.stringify(ia)}, shortCircuit: true };
  return context.parentURL?.endsWith("/api/cron/sync-reviews.ts") && r.url.includes("/server/services/") && !r.url.endsWith("-logic.ts")
    ? { url: ${JSON.stringify(falsos)}, shortCircuit: true } : r;
}
`), import.meta.url);

const { pg, criarTabela } = await import("./setup/fakes/db.ts");
const { reviewSyncService } = await import(new URL("../server/services/review-sync-service.ts?real", import.meta.url).href);
const { sendWeeklyReports } = await import("../server/services/weekly-report.ts");

const relogio = Date.now, rede = globalThis.fetch;
let zero = 0, desde = 0, avanco = 0; // hora marcada pelo teste + o que passou de verdade + o que o teste avançou
const marcarHora = (iso: string) => { zero = Date.parse(iso); desde = relogio(); avanco = 0; };
const emails: { to: string; text: string }[] = [];
before(async () => {
  for (const t of [adminAuditLog, socialPlatformConnections, users, establishments, reviews, responses]) await criarTabela(t);
  await pg.exec("CREATE TABLE email_log (id serial PRIMARY KEY, user_id int, kind text, ref text, ok boolean, sent_at timestamptz DEFAULT now(), UNIQUE (user_id, kind, ref))");
  Date.now = () => zero + (relogio() - desde) + avanco;
  Object.assign(process.env, { CRON_SECRET: "segredo-de-teste", RESEND_API_KEY: "teste", EMAIL_FROM: "teste@exemplo.pt" });
  globalThis.fetch = (async (alvo: any, init: any) => {
    assert.match(String(alvo), /^https:\/\/api\.resend\.com\//);
    const { to, text } = JSON.parse(init.body);
    emails.push({ to: to[0], text });
    return Response.json({ id: "1" });
  }) as typeof fetch;
});
after(async () => { Date.now = relogio; globalThis.fetch = rede; await pg.close(); });

type Passo = { nome: string; inicio: number; prazo?: number };
/** Corre o agendamento com passos falsos. `ao(nome)`: o que o passo devolve (por omissão, corre bem). */
async function correr(ao: (nome: string) => any = () => ({ ok: true })) {
  const passos: Passo[] = [];
  const inicioDaNoite = Date.now();
  // Pior caso: cada passo com prazo gasta-o até ao fim.
  (globalThis as any).passoFalso = async (nome: string, deadline?: number) => {
    const inicio = (Date.now() - inicioDaNoite) / 1000;
    const prazo = deadline === undefined ? undefined : (deadline - inicioDaNoite) / 1000;
    passos.push({ nome, inicio, prazo });
    if (prazo !== undefined && prazo > inicio) avanco += (prazo - inicio) * 1000;
    return ao(nome);
  };
  const { default: handler } = await import("../api/cron/sync-reviews.ts");
  let resposta: any;
  const res: any = { status() { return res; }, json(corpo: any) { resposta = corpo; return res; } };
  await handler({ headers: { authorization: "Bearer segredo-de-teste" } } as any, res);
  return { passos, ordem: passos.map((p) => p.nome), resposta };
}
const registos = async () => (await pg.query<any>("SELECT details FROM admin_audit_log ORDER BY id")).rows.map((r) => r.details);

for (const [noite, hora, relatorio] of [["segunda", "2026-12-21T03:00:00Z", true], ["quarta", "2026-12-23T03:00:00Z", false]] as const) {
  test(`${noite}: cada passo tem tempo para trabalhar, mesmo no pior caso, e tudo acaba antes do limite da função`, async () => {
    marcarHora(hora);
    const limite = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8")).functions["api/cron/sync-reviews.ts"].maxDuration;
    const { passos, ordem, resposta } = await correr((nome) => (nome === "syncAllConnectedPlatforms" ? { total: 3, pending: 2, failed: 1 } : { ok: true }));

    assert.equal(resposta.ok, true);
    // O relatório semanal e o teste da visibilidade na IA (qualquer noite serve) nunca correm na mesma noite.
    const fora = relatorio ? "runDueVisibilityTests" : "sendWeeklyReports";
    assert.deepEqual([...new Set(ordem)].sort(), [...FUNCOES.filter((f) => f !== fora), "syncAllConnectedPlatforms", "processNewReviewsBatch"].sort());
    const vez = (nome: string) => ordem.indexOf(nome);
    assert.equal(ordem[0], "sendComplaintDeadlineAlerts", "o prazo legal das reclamações é o primeiro de todos");
    assert.ok(vez("sendScheduleReminders") < vez("syncAllConnectedPlatforms"), "os lembretes do dia saem antes da sincronização");
    assert.ok(ordem.lastIndexOf("sendScheduleReminders") > vez("syncAllConnectedPlatforms"), "e os que não couberam têm uma segunda passagem");
    assert.ok(vez("syncAllConnectedPlatforms") < vez("processNewReviewsBatch"), "as respostas automáticas usam o que a sincronização trouxe");
    assert.ok(vez("processNewReviewsBatch") < vez("notifyNewReviews"), "não se avisa do que já foi respondido");
    assert.ok(vez("renewFreePlans") < vez("sendMonthlyConnectionTests"), "quem passou ao Gratuito não recebe o teste mensal");
    for (const p of passos) {
      if (["runRetention", "notifyNewReviews", "renewFreePlans"].includes(p.nome)) continue; // passos rápidos, sem prazo
      assert.ok(p.prazo !== undefined, `${p.nome} tem de ter prazo`);
      const folga = p.nome === "runDueVisibilityTests" ? 45 : 0; // só começa um negócio se faltarem 45 s
      assert.ok(p.prazo - folga - p.inicio >= 9, `${p.nome} arranca aos ${Math.round(p.inicio)} s e pára aos ${p.prazo} s: sem tempo para trabalhar`);
      // O último trabalho começa mesmo em cima do prazo e ainda tem de acabar: no relatório, a IA (26 s) e o email (10 s).
      const demora = p.nome === "sendWeeklyReports" ? 36 : 10;
      assert.ok(p.prazo + demora <= limite, `${p.nome} pode ser cortado a meio pela Vercel`);
    }
    const registo = (await registos()).at(-1);
    assert.deepEqual([registo.ok, registo.imported, registo.pendingConnections, registo.failedConnections], [true, 3, 2, 1]);
  });
}

test("o registo abre-se no início (uma execução cortada fica à vista) e um passo que falha não pára os outros", async () => {
  marcarHora("2026-12-23T03:00:00Z");
  await pg.exec("DELETE FROM admin_audit_log");
  let aMeio: any;
  const { ordem, resposta } = await correr((nome) => {
    if (nome === "sendComplaintDeadlineAlerts") return registos().then(([r]) => { aMeio = r; });
    if (nome === "syncAllConnectedPlatforms") throw new Error("base de dados em baixo");
    return { ok: true };
  });
  assert.equal(aMeio.ok, false);
  assert.match(aMeio.error, /interrompida antes do fim/);
  assert.equal(resposta.ok, false);
  assert.ok(ordem.includes("runDueVisibilityTests"), "os passos seguintes correm à mesma");
  const [registo, ...outros] = await registos();
  assert.equal(outros.length, 0, "é sempre a mesma linha");
  assert.equal(registo.error, "base de dados em baixo");
  assert.equal(registo.pendingConnections, null, "sem saber quantas ficaram, não diz 0");
});

test("avisos no telemóvel: saem de dia; de noite só se a sincronização de hora a hora estiver parada", async () => {
  marcarHora("2026-12-23T03:00:00Z");
  await pg.exec("DELETE FROM admin_audit_log; INSERT INTO admin_audit_log (id, action, details, created_at) VALUES (900, 'hourly_sync', '{\"push\":{\"sent\":0}}', now() - interval '5 hours')");
  assert.ok(!(await correr()).ordem.includes("notifyNewReviews"));
  assert.deepEqual((await registos()).find((d) => d?.push).push, { waiting: "8h" });
  await pg.exec("UPDATE admin_audit_log SET created_at = now() - interval '2 days' WHERE id = 900");
  assert.ok((await correr()).ordem.includes("notifyNewReviews"));
  await pg.exec("DELETE FROM admin_audit_log");
});

test("sincronização: começa pela ligação há mais tempo à espera, pára no prazo e uma que falha não pára as outras", async () => {
  marcarHora("2026-12-23T03:00:00Z");
  await pg.exec(`INSERT INTO social_platform_connections (id, user_external_id, establishment_id, platform, status, last_sync_at) VALUES
    (1, 'a', 1, 'google', 'connected', '2026-12-22T03:00:00Z'), (2, 'b', 2, 'google', 'connected', NULL),
    (3, 'c', 3, 'facebook', 'connected', '2026-12-20T03:00:00Z'), (4, 'd', 4, 'google', 'expired', NULL);`);
  const vistas: number[] = [], prazos: unknown[] = [];
  const sincronizar = reviewSyncService.syncConnections;
  reviewSyncService.syncConnections = async (rows: any[], opts: any) => { vistas.push(...rows.map((r) => r.id)); prazos.push(opts.deadline); avanco += 40_000; return { total: 1 }; };
  const deadline = Date.now() + 60_000;
  assert.deepEqual(await reviewSyncService.syncAllConnectedPlatforms({ deadline }), { total: 2, pending: 1, failed: 0 });
  assert.deepEqual(vistas, [2, 3]); // a 1 é a mais recente: fica para a noite seguinte
  assert.deepEqual(prazos, [deadline, deadline]); // o prazo vale também dentro de cada ligação
  reviewSyncService.syncConnections = async ([row]: any[]) => { if (row.id === 2) throw new Error("falhou"); return { total: 1 }; };
  assert.deepEqual(await reviewSyncService.syncAllConnectedPlatforms(), { total: 2, pending: 0, failed: 1 }); // sem prazo, faz todas
  reviewSyncService.syncConnections = sincronizar;

  // A ordem depende desta marca: sem ela, a mesma ligação era sempre a primeira.
  await reviewSyncService.markSynced(2, { provider: "google", ok: true });
  const { rows } = await pg.query<any>("SELECT last_sync_at, meta FROM social_platform_connections WHERE id = 2");
  assert.ok(rows[0].last_sync_at);
  assert.equal(rows[0].meta.lastSync.ok, true);
});

test("relatório semanal: à segunda, quem ficou por sincronizar espera pela terça em vez de receber números errados", async () => {
  await pg.exec(`DELETE FROM social_platform_connections;
    INSERT INTO users (id, email, first_name, is_active, is_sandbox) VALUES (1, 'ana@exemplo.pt', 'Ana', true, false), (2, 'rui@exemplo.pt', 'Rui', true, false), (3, 'eva@exemplo.pt', 'Eva', true, false), (4, 'zita@exemplo.pt', 'Zita', true, false);
    INSERT INTO establishments (id, user_id, name) VALUES (10, 1, 'O Pátio'), (20, 2, 'O Lagar'), (30, 3, 'A Horta'), (40, 4, 'O Cais');
    INSERT INTO reviews (id, establishment_id, platform, kind, rating, review_date) VALUES
      (1, 10, 'google', 'avaliacao', 5, '2026-12-16'), (2, 20, 'google', 'avaliacao', 2, '2026-12-17'), (3, 30, 'google', 'avaliacao', 4, '2026-12-18'), (5, 40, 'google', 'avaliacao', 5, '2026-12-18');
    INSERT INTO social_platform_connections (id, user_id, establishment_id, platform, status, last_sync_at, meta) VALUES
      (1, 1, 10, 'google', 'connected', '2026-12-21T03:01:00Z', '{}'), (2, 2, 20, 'google', 'connected', '2026-12-20T03:01:00Z', '{}'),
      (3, 3, 30, 'facebook', 'connected', NULL, '{}'), (4, 3, 30, 'google', 'expired', NULL, '{}'), (5, 4, 40, 'google', 'connected', '2026-12-21T03:02:00Z', '{"lastSync":{"partial":true}}');`);
  // A ligação da Eva nunca sincroniza (Facebook sem página): não a faz esperar. A da Zita foi cortada a meio: espera.
  marcarHora("2026-12-21T03:04:00Z");
  await sendWeeklyReports({ now: new Date(Date.now()), deadline: Date.now() + 30_000 });
  assert.deepEqual(emails.map((e) => e.to).sort(), ["ana@exemplo.pt", "eva@exemplo.pt"]);

  // Na noite de terça chega a avaliação de domingo e o relatório do Rui sai completo. Os outros não recebem outra vez.
  await pg.exec("INSERT INTO reviews (id, establishment_id, platform, kind, rating, review_date) VALUES (4, 20, 'google', 'avaliacao', 1, '2026-12-20')");
  emails.length = 0;
  marcarHora("2026-12-22T03:04:00Z");
  await sendWeeklyReports({ now: new Date(Date.now()), deadline: Date.now() + 30_000 });
  assert.deepEqual(emails.map((e) => e.to).sort(), ["rui@exemplo.pt", "zita@exemplo.pt"]);
  assert.match(emails.find((e) => e.to.startsWith("rui"))!.text, /2 avaliações/);
});

test("relatório semanal: fora do prazo segue sem as sugestões da IA, em vez de ser cortado", async () => {
  await pg.exec(`DELETE FROM email_log; DELETE FROM social_platform_connections; DELETE FROM reviews; DELETE FROM establishments; DELETE FROM users WHERE id > 1;
    INSERT INTO establishments (id, user_id, name) VALUES (10, 1, 'O Pátio'), (11, 1, 'A Horta');
    INSERT INTO reviews (id, establishment_id, platform, kind, rating, review_text, review_date) VALUES
      (1, 10, 'google', 'avaliacao', 5, 'Muito bom, voltarei.', '2026-12-16'), (2, 10, 'google', 'avaliacao', 2, 'Esperei uma hora.', '2026-12-17'),
      (3, 11, 'google', 'avaliacao', 5, 'Tudo perfeito, obrigado.', '2026-12-16'), (4, 11, 'google', 'avaliacao', 1, 'Comida fria na mesa.', '2026-12-17');`);
  emails.length = 0;
  let pedidos = 0;
  (globalThis as any).iaFalsa = () => { pedidos++; avanco += 40_000; return "Reforçar a sala ao almoço de domingo."; };
  marcarHora("2026-12-21T03:04:00Z");
  await sendWeeklyReports({ now: new Date(Date.now()), deadline: Date.now() + 30_000 });
  assert.equal(pedidos, 1); // o segundo negócio já passava do prazo
  assert.equal(emails.length, 1);
  assert.match(emails[0].text, /O Pátio[\s\S]*A Horta/);
});
