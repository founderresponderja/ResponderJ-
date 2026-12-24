// Saúde e bugs na conta de administração, com avisos no telemóvel (folha 11, aprovada a 23/12/2026).
// Serviços e PostgreSQL verdadeiros; Expo e Resend simulados.
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pg, criarTabela } from "./setup/base-em-memoria.ts";

process.env.RESEND_API_KEY = "re_teste"; process.env.EMAIL_FROM = "Teste <teste@exemplo.pt>";
const s = await import("../shared/schema.ts");
const { notifyBug, notifyHealth, readHealth } = await import("../server/services/health-service.ts");
const { runHealth, groupErrors, stillRunning, bugNotice } = await import("../server/services/health-logic.ts");
const { recordAppError } = await import("../server/services/error-tracking.ts");
const { INTERRUPTED } = await import("../server/utils/scheduled-run.ts");
const app = await import("../mobile/src/lib/administracao.ts");
const { avisoDaAdministracao, destinoDaNotificacao } = await import("../mobile/src/lib/push-destino.ts");

const avisos: any[] = [], emails: any[] = [];
let expo: "ok" | "error" = "ok", resend = 200, bilhete = 0;
let recibo: any = { status: "ok" }, falhasRecibo = 0;
const { receiptWaits, checkPushReceipts } = await import("../server/services/push-service.ts");
receiptWaits.splice(0, 3, 1, 1, 1);
const rede = globalThis.fetch;
const migracao = (f: string) => pg.exec(readFileSync(new URL(`../migrations/${f}`, import.meta.url), "utf8"));
before(async () => {
  for (const t of [s.users, s.adminAuditLog, s.socialPlatformConnections]) await criarTabela(t);
  for (const f of ["20261117_16_app_errors.sql", "20261222_03_limites_por_dia.sql", "20261223_01_avisos_administracao.sql", "20261223_02_recibos_notificacoes.sql"]) await migracao(f);
  await pg.exec("CREATE TABLE push_tokens (user_id int, token text, lang text, member_id int)");
  await pg.exec(`INSERT INTO users (id, email, is_admin, is_super_admin, is_active, is_sandbox) VALUES
    (1, 'chefe@exemplo.pt', true, true, true, false), (2, 'cliente@exemplo.pt', false, false, true, false), (3, 'saiu@exemplo.pt', true, false, false, false), (4, 'demo@exemplo.pt', false, false, true, true)`);
  globalThis.fetch = (async (url: any, init: any) => {
    const corpo = JSON.parse(init.body);
    if (String(url).endsWith("/getReceipts") && falhasRecibo-- > 0) return new Response("em baixo", { status: 503 });
    if (String(url).endsWith("/getReceipts")) return Response.json({ data: Object.fromEntries((corpo.ids as string[]).map((id) => [id, recibo])) });
    if (String(url).startsWith("https://exp.host/")) { avisos.push(...corpo); return Response.json({ data: corpo.map(() => ({ status: expo, message: "falta a chave", ...(expo === "ok" ? { id: `t${++bilhete}` } : {}) })) }); }
    if (String(url).startsWith("https://api.resend.com/")) { if (resend !== 200) return Response.json({ message: "em baixo" }, { status: resend }); emails.push(corpo); return Response.json({ id: "x" }); }
    throw new Error(`pedido inesperado: ${url}`);
  }) as typeof fetch;
});
after(() => { globalThis.fetch = rede; });
const passagem = (acao: string, horas: number, details: object) => pg.query("INSERT INTO admin_audit_log (id, action, created_at, details) VALUES ((SELECT coalesce(max(id),0)+1 FROM admin_audit_log), $1, now() - make_interval(mins => $2::int), $3)", [acao, Math.round(horas * 60), JSON.stringify(details)]);
beforeEach(async () => {
  expo = "ok"; resend = 200; recibo = { status: "ok" }; falhasRecibo = 0; avisos.length = 0; emails.length = 0;
  await pg.exec("TRUNCATE admin_audit_log, social_platform_connections, app_errors, daily_usage, operator_alerts, push_tokens, push_receipts");
  await pg.exec("INSERT INTO push_tokens VALUES (1, 'ExponentPushToken[chefe]', 'pt', NULL), (2, 'ExponentPushToken[cliente]', 'pt', NULL), (3, 'ExponentPushToken[saiu]', 'pt', NULL)");
  await passagem("hourly_sync", 1, { ok: true }); await passagem("cron_sync", 6, { ok: true });
});

test("tudo bem: nenhum aviso; as contas de demonstração não contam", async () => {
  await pg.exec("INSERT INTO social_platform_connections (id, user_id, platform, status) VALUES (1, 2, 'google', 'connected'), (2, 4, 'google', 'expired'), (3, 2, 'facebook', 'disconnected')");
  const { view } = await readHealth();
  assert.deepEqual([view.problems, view.connections.ok, view.connections.failing.length, view.hourly.reason, view.nightly.reason], [0, 1, 0, "ok", "ok"]);
  assert.deepEqual(await notifyHealth(), { problems: 0, new: 0 });
  assert.equal(avisos.length + emails.length, 0);
});

test("CSP em observação: fica registada, mas não é uma avaria e não avisa ninguém", async () => {
  await recordAppError({ source: "client", kind: "csp", message: "CSP: frame-src bloquearia https://extensao.exemplo", path: "/" });
  assert.equal((await pg.query("SELECT 1 FROM app_errors")).rows.length, 1);
  assert.deepEqual(await notifyHealth(), { problems: 0, new: 0 });
  await recordAppError({ source: "client", kind: "error", message: "partiu", path: "/" });
  assert.equal((await notifyHealth() as any).new, 1);
});

test("ligação expirada: avisa uma vez, só a administração ativa; se passar e voltar, avisa outra vez", async () => {
  await pg.exec("INSERT INTO social_platform_connections (id, user_id, platform, status) VALUES (6, 2, 'google', 'expired')");
  await notifyHealth(); await notifyHealth();
  assert.deepEqual(avisos.map((a) => a.to), ["ExponentPushToken[chefe]"]);
  assert.match(avisos[0].body, /ligação de um cliente ao Google expirou/);
  assert.doesNotMatch(JSON.stringify(avisos), /cliente@exemplo/, "o email do cliente não sai do servidor");
  assert.equal(emails.length, 0);
  await pg.exec("UPDATE social_platform_connections SET status = 'connected'"); await notifyHealth();
  await pg.exec("UPDATE social_platform_connections SET status = 'expired'"); await notifyHealth();
  assert.equal(avisos.length, 2);
});

test("sem telemóvel que receba, cada problema novo vai por email, mesmo dois no mesmo dia", async () => {
  await pg.exec("DELETE FROM push_tokens WHERE user_id = 1");
  await pg.exec("INSERT INTO social_platform_connections (id, user_id, platform, status) VALUES (6, 2, 'google', 'expired')"); await notifyHealth();
  await pg.exec("INSERT INTO social_platform_connections (id, user_id, platform, status) VALUES (7, 2, 'facebook', 'expired')"); await notifyHealth();
  assert.deepEqual(emails.map((e) => String(e.to)), ["chefe@exemplo.pt", "chefe@exemplo.pt"]);
  // Um que passou e voltou, junto com um novo: o novo não se perde por o primeiro já ter ido por email hoje.
  await pg.exec("UPDATE social_platform_connections SET status = 'connected'"); await notifyHealth();
  await pg.exec("UPDATE social_platform_connections SET status = 'expired' WHERE id = 6"); await pg.exec("INSERT INTO social_platform_connections (id, user_id, platform, status) VALUES (8, 2, 'facebook', 'expired')"); await notifyHealth();
  assert.equal(emails.length, 3); emails.length = 2;
  // Falta a chave do Firebase: a Expo recusa, e o aviso segue por email.
  await pg.exec("INSERT INTO push_tokens VALUES (1, 'ExponentPushToken[chefe]', 'pt', NULL)"); expo = "error";
  await notifyBug({ id: 12, severity: "high", category: "publishing" });
  assert.equal(emails.length, 3);
});

test("se o aviso não chegar a ninguém, a passagem seguinte tenta outra vez", async () => {
  await pg.exec("INSERT INTO social_platform_connections (id, user_id, platform, status) VALUES (6, 2, 'google', 'expired')");
  expo = "error"; resend = 500;
  assert.equal((await notifyHealth()).told, false);
  resend = 200; await notifyHealth();
  assert.equal(emails.length, 1, "o limite de um email por dia não ficou gasto com o que falhou");
  // Teto do dia gasto: fica por avisar.
  await pg.exec("TRUNCATE operator_alerts"); await pg.exec("UPDATE daily_usage SET used = 20 WHERE key = 'dia:avisos-saude'"); expo = "ok";
  assert.equal((await notifyHealth()).told, false); await pg.exec("DELETE FROM daily_usage"); await notifyHealth();
  assert.equal(avisos.filter((a) => a.title === "Problema na app").length, 3, "as duas recusadas pela Expo e a de agora");
});

test("a Expo aceita e a Google recusa: o recibo diz porquê, e o aviso segue por email", async () => {
  recibo = { status: "error", message: "x", details: { error: "MismatchSenderId" } };
  await notifyBug({ id: 12, severity: "high", category: "publishing" });
  await new Promise((r) => setTimeout(r, 200));
  assert.ok(emails.some((e) => /Bug novo/.test(e.subject)), "o bug chega por email");
  const { rows } = await pg.query<any>("SELECT kind, message, count FROM app_errors");
  assert.deepEqual(rows.map((r) => [r.kind, r.message]), [["push", "Notificações recusadas: MismatchSenderId"]], "e fica à vista em Saúde");
  assert.equal((await pg.query<any>("SELECT count(*)::int AS n FROM push_receipts")).rows[0].n, 0);
});

test("uma falha ao pedir o recibo não perde o aviso: volta a perguntar e, sem resposta, manda email", async () => {
  falhasRecibo = 1;
  await notifyBug({ id: 13, severity: "high", category: "publishing" });
  assert.equal(emails.length, 0, "à segunda pergunta soube que chegou");
  recibo = undefined;
  await notifyBug({ id: 14, severity: "high", category: "publishing" });
  assert.equal(emails.length, 1, "sem recibo, segue por email");
});

test("recibos por ler: app desinstalada sai da lista; sem recibo, fica para a passagem seguinte", async () => {
  await pg.exec("INSERT INTO push_receipts (ticket_id, token) VALUES ('a', 'ExponentPushToken[cliente]'); INSERT INTO push_receipts (ticket_id, token, created_at) VALUES ('velho', 'x', now() - interval '2 days')");
  recibo = undefined;
  assert.deepEqual(await checkPushReceipts(), { delivered: 0, gone: 0, refused: 0 });
  recibo = { status: "error", details: { error: "DeviceNotRegistered" } };
  assert.deepEqual(await checkPushReceipts(), { delivered: 0, gone: 1, refused: 0 });
  assert.equal((await pg.query<any>("SELECT count(*)::int AS n FROM push_tokens WHERE user_id = 2")).rows[0].n, 0);
  assert.match(readFileSync(new URL("../server/services/hourly-sync.ts", import.meta.url), "utf8"), /step\("push receipts", checkPushReceipts\)/);
});

test("duas verificações cruzadas: a que leu antes não apaga o aviso da outra", async () => {
  const { pool } = await import("./setup/fakes/db.ts");
  const verdadeira = pool.query; let espera: Promise<unknown> | null = null;
  pool.query = (async (texto: string, p?: unknown[]) => {
    if (texto.startsWith("DELETE FROM operator_alerts WHERE key <>") && !espera) {
      espera = (async () => { await pg.exec("INSERT INTO social_platform_connections (id, user_id, platform, status) VALUES (6, 2, 'google', 'expired')"); await notifyHealth(); })();
      await espera;
    }
    return verdadeira(texto, p);
  }) as typeof pool.query;
  try { await notifyHealth(); } finally { pool.query = verdadeira; }
  await notifyHealth();
  assert.equal(avisos.length, 1);
});

test("ligação por acabar não conta como a funcionar; erro novo de madrugada não arrasta outros problemas", async () => {
  await pg.exec("INSERT INTO social_platform_connections (id, user_id, platform, status) VALUES (1, 2, 'google', 'pending_location'), (6, 2, 'facebook', 'expired')");
  const { connections } = (await readHealth()).view;
  assert.deepEqual([connections.ok, connections.pending, connections.failing.length], [0, 1, 1]);
  await recordAppError({ source: "server", kind: "x", message: "novo", path: "/x" }); await new Promise((r) => setTimeout(r, 150));
  assert.deepEqual(avisos.map((a) => a.body), ["Erro técnico novo no servidor."]);
  await notifyHealth(); assert.match(avisos[1].body, /Facebook expirou/);
});

test("bug novo: gravidade e categoria, sem o texto do cliente; o toque abre esse bug", async () => {
  await notifyBug({ id: 12, severity: "high", category: "publishing" });
  assert.equal(avisos[0].title, "Bug novo · gravidade alta");
  assert.equal(avisos[0].body, "Publicação de respostas. Toque para ver.");
  assert.equal(destinoDaNotificacao(avisos[0].data), "/bug/12");
  assert.ok(avisoDaAdministracao(avisos[0].data));
  assert.ok(bugNotice({ id: 1, severity: "estranha", category: "estranha" }).title.pt);
  assert.match(readFileSync(new URL("../server/services/incident-service.ts", import.meta.url), "utf8"), /keepAlive\(notifyBug\(inc\)\);\s+if \(!customer\) return inc;/, "também avisa dos reportes de quem não é cliente");
});

test("erro do servidor que nunca tinha acontecido avisa logo; repetido, não; do navegador, espera pela passagem", async () => {
  const erro = (source: "server" | "client", message: string, path: string) => recordAppError({ source, kind: "x", message, path });
  await erro("server", "falhou a base", "/api/inbox"); await new Promise((r) => setTimeout(r, 150));
  assert.equal(avisos.length, 1); assert.match(avisos[0].body, /Erro técnico novo no servidor/);
  await erro("server", "falhou a base", "/api/inbox"); await erro("client", "Failed to load", "/blog"); await new Promise((r) => setTimeout(r, 150));
  assert.equal(avisos.length, 1);
  await erro("client", "Failed to load", "/pricing"); await notifyHealth();
  assert.equal(avisos.length, 2, "o mesmo erro em duas páginas é um aviso");
  assert.equal((await readHealth()).view.errors.find((e) => e.source === "client")?.paths, 2);
});

test("passagem de hora a hora parada: a da noite avisa; se só houver outros problemas, espera pelas 8h", async () => {
  await pg.exec("INSERT INTO social_platform_connections (id, user_id, platform, status) VALUES (6, 2, 'google', 'expired')");
  await notifyHealth({ onlyIfHourlyStopped: true });
  assert.equal(avisos.length, 0, "às 3h não acorda ninguém por uma ligação expirada");
  await pg.exec("DELETE FROM admin_audit_log WHERE action = 'hourly_sync'"); await passagem("hourly_sync", 17, { ok: true });
  await notifyHealth({ onlyIfHourlyStopped: true });
  assert.equal(avisos[0].title, "2 problemas na app"); assert.match(avisos[0].body, /não estão a chegar de hora a hora/);
  assert.match(readFileSync(new URL("../api/cron/sync-reviews.ts", import.meta.url), "utf8"), /notifyHealth\(\{ onlyIfHourlyStopped: true \}\)/);
  assert.match(readFileSync(new URL("../server/services/hourly-sync.ts", import.meta.url), "utf8"), /closeRun\([\s\S]*step\("health alerts", notifyHealth\)/, "depois de fechar o registo");
});

test("passagens: falhada, atrasada, sem registo e a meio", () => {
  const agora = Date.parse("2026-12-23T10:00:00Z");
  const r = (h: number, details: any) => ({ createdAt: new Date(agora - h * 3600_000), details });
  assert.equal(runHealth(r(1, { ok: false, error: "x" }), 12, agora).reason, "failed");
  assert.equal(runHealth(r(13, { ok: true }), 12, agora).reason, "late");
  assert.equal(runHealth(null, 12, agora).reason, "never");
  assert.equal(stillRunning(r(0.01, INTERRUPTED), agora), true, "começou agora: ainda não falhou");
  assert.equal(stillRunning(r(1, INTERRUPTED), agora), false);
  assert.equal(groupErrors([]).length, 0);
});

test("app: prazos, estado e histórico em palavras", () => {
  const agora = new Date(2026, 11, 23, 10, 0);
  const em = (d: number, h = 12) => new Date(2026, 11, d, h, 0).toISOString();
  const p = (dueAt: string, status: any = "open") => app.prazo({ dueAt, status, resolvedAt: null }, agora);
  assert.deepEqual([p(em(24)).texto, p(em(23, 18)).texto, p(em(30)).texto, p(em(22))], ["Prazo: amanhã", "Prazo: hoje", "Prazo: 30/12", { texto: "Passou o prazo", passou: true }]);
  assert.equal(p(em(1), "resolved").passou, false);
  assert.deepEqual([app.quando(em(23, 9), agora), app.quando(em(22, 22), agora), app.quando(em(17), agora)], ["hoje às 09:00", "ontem às 22:00", "17/12"]);
  assert.equal(app.estadoDoBug({ status: "in_progress", assignedEmail: "Eu@exemplo.pt" }, "eu@exemplo.pt"), "Em curso · consigo");
  assert.equal(app.textoDoEvento({ id: 1, type: "classified", details: { severity: "high", ai: true }, createdAt: em(23), actorEmail: null }), "Classificado pela IA: gravidade alta");
  assert.deepEqual([destinoDaNotificacao({ screen: "saude" }), destinoDaNotificacao({ screen: "bugs" }), destinoDaNotificacao({ screen: "bugs", incidentId: -1 })], ["/", "/bugs", "/bugs"]);
  assert.equal(avisoDaAdministracao({ screen: "inbox" }), false);
});

const ler = (f: string) => readFileSync(new URL(`../mobile/src/${f}`, import.meta.url), "utf8");
test("app: separadores da administração, termos só para clientes, sem compras fora da app no iPhone", () => {
  const l = ler("app/(app)/_layout.tsx");
  assert.match(l, /const admin = papel === 'administracao' && !demo;/);
  assert.match(l, /useTermos\(papel === 'cliente' && !demo \? userId \?\? null : null\)/);
  assert.match(l, /if \(avisoDaAdministracao\(dados\) && demoAtual\(\)\) mudarDemo\(null\);/);
  assert.match(l, /const pronto = !!isSignedIn && !!papel && confirmado && termos\.a === 'aceites';/, "a notificação não passa à frente dos Termos");
  assert.match(l, /if \(pedir && router\.canDismiss\(\)\) router\.dismissAll\(\)/);
  assert.ok(l.indexOf("if (admin)") < l.indexOf('name="social"'));
  assert.match(ler("app/(app)/social.tsx"), /if \(foraDoPlano\(uso\)\) return <ForaDoPlano \/>;/);
  for (const f of ["app/(app)/social.tsx", "app/(app)/settings.tsx"]) assert.match(ler(f), /\{Platform\.OS === 'ios' \? null : \(?[\s\S]{0,140}responderja\.pt|\{Platform\.OS === 'ios' \? null : \(\s+<Text[\s\S]{0,200}responderja\.pt/, f);
  assert.match(ler("app/bug/[id].tsx"), /cachePolicy="memory"/);
});
