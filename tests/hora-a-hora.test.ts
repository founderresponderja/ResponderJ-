// Sincronização de hora a hora, das 8h às 22h (22/12/2026). Rotas, serviços e PostgreSQL verdadeiros; Google, Expo e Resend simulados.
import { test, after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { arrancar } from "./setup/google-api.ts";

const t = await arrancar();
const { criarTabela } = await import("./setup/fakes/db.ts");
const { adminAuditLog, agencies, agencyMembers } = await import("../shared/schema.ts");
const { POST } = await import("../api/schedules/hourly-reviews.ts");
const { HOURLY_DEADLINES } = await import("../server/services/hourly-sync.ts");
const { reviewSyncService } = await import("../server/services/review-sync-service.ts");
const { automationService } = await import("../server/services/automation-service.ts");

const avisos: any[] = [], emails: any[] = [];
let expoAvariada = false;
const rede = globalThis.fetch;
before(async () => {
  for (const tabela of [adminAuditLog, agencies, agencyMembers]) await criarTabela(tabela);
  for (const linha of [
    "ALTER TABLE admin_audit_log ALTER COLUMN created_at SET DEFAULT now()",
    "CREATE TABLE push_tokens (user_id int, token text, lang text, member_id int)",
    "CREATE TABLE email_log (id serial PRIMARY KEY, user_id int, kind text, ref text, ok boolean, UNIQUE (user_id, kind, ref))",
  ]) await t.sql(linha);
  Object.assign(process.env, { RESEND_API_KEY: "teste", EMAIL_FROM: "teste@exemplo.pt" });
  globalThis.fetch = (async (alvo: any, init: any = {}) => {
    const url = String(typeof alvo === "string" ? alvo : alvo.url ?? alvo);
    if (url.startsWith("https://exp.host/")) {
      if (expoAvariada) return Response.json({ errors: ["em baixo"] }, { status: 503 });
      const lote = JSON.parse(init.body); avisos.push(...lote);
      return Response.json({ data: lote.map(() => ({ status: "ok" })) });
    }
    if (url.startsWith("https://api.resend.com/")) { emails.push(JSON.parse(init.body)); return Response.json({ id: "1" }); }
    return rede(alvo, init);
  }) as typeof fetch;
});
after(() => t.fechar());
beforeEach(async () => {
  await t.limpar();
  await t.sql("DELETE FROM admin_audit_log"); await t.sql("DELETE FROM push_tokens"); await t.sql("DELETE FROM email_log");
  await t.sql("INSERT INTO push_tokens (user_id, token, lang) VALUES (1, 'ExponentPushToken[ana]', 'pt')");
  await t.sql("DELETE FROM social_platform_connections WHERE platform = 'facebook'");
  avisos.length = 0; emails.length = 0; expoAvariada = false;
});

const pedido = (tipo = "com.vercel.schedule.v1beta") => new Request("https://interno.invalid/api/schedules/hourly-reviews", { method: "POST", headers: { "ce-type": tipo } });
const passagem = async () => { const r = await POST(pedido()); return { status: r.status, ...(await r.json()) }; };
/** Faz de conta que a passagem anterior foi há uma hora. */
const umaHoraDepois = () => t.sql("UPDATE admin_audit_log SET created_at = created_at - interval '1 hour'");
const agora = new Date().toISOString();
const joana = { reviewId: "nova-1", autor: "Joana Lopes", estrelas: "FIVE", texto: "Comida ótima.", criada: agora };

test("vercel.json: de hora a hora, das 8h às 22h de Lisboa, numa função que só a Vercel chama e que cabe no tempo", () => {
  const v = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  assert.deepEqual(v.schedules["hourly-reviews"], { schedule: "0 8-22 * * *", timezone: "Europe/Lisbon", function: "api/schedules/hourly-reviews" });
  const f = v.functions["api/schedules/hourly-reviews.ts"];
  assert.deepEqual(f.experimentalTriggers, [{ type: "schedule/v1beta" }], "sem isto a função ficava com endereço público");
  // A última resposta automática começa em cima do prazo (IA: 26 s, mais o email); depois ainda sai o aviso (10 s por lote).
  assert.ok(HOURLY_DEADLINES.sync + 30 <= HOURLY_DEADLINES.automation && HOURLY_DEADLINES.automation + 26 + 10 + 10 <= f.maxDuration);
  assert.equal(v.crons.length, 1, "a passagem da noite continua");
});

test("uma passagem: importa o que é novo, avisa no telemóvel e fica no registo; a seguinte não repete o aviso", async () => {
  t.google.por(joana);
  const r = await passagem();
  assert.deepEqual([r.status, r.ok, r.imported], [200, true, 1]);
  assert.deepEqual(avisos.map((a) => [a.to, a.title]), [["ExponentPushToken[ana]", "Nova avaliação"]]);
  assert.match(avisos[0].body, /Joana Lopes deixou uma avaliação \(5★\) · O Pátio/);
  const [registo] = await t.sql("SELECT action, details FROM admin_audit_log");
  assert.deepEqual([registo.action, registo.details.ok, registo.details.imported, registo.details.push.sent], ["hourly_sync", true, 1, 1]);
  await umaHoraDepois();
  assert.equal((await passagem()).imported, 0);
  assert.equal(avisos.length, 1);
});

test("avaliações que a passagem da noite trouxe dão aviso de manhã", async () => {
  t.google.por(joana);
  await reviewSyncService.syncAllConnectedPlatforms();
  assert.equal(avisos.length, 0);
  assert.equal((await passagem()).imported, 0);
  assert.equal(avisos.length, 1);
});

test("a primeira importação traz anos de avaliações e não dá aviso", async () => {
  t.google.por({ ...joana, criada: "2024-03-01T12:00:00Z" });
  assert.equal((await passagem()).imported, 1);
  assert.equal(avisos.length, 0);
});

test("se a Expo falhar, o aviso sai na passagem seguinte", async () => {
  t.google.por(joana);
  expoAvariada = true;
  assert.equal((await passagem()).ok, true, "a sincronização correu bem");
  assert.match((await t.sql("SELECT details FROM admin_audit_log"))[0].details.push.error, /Expo push 503/);
  expoAvariada = false;
  await umaHoraDepois();
  await passagem();
  assert.equal(avisos.length, 1);
});

test("a mesma passagem entregue duas vezes, ou várias atrasadas de seguida, só corre uma vez", async () => {
  t.google.por(joana);
  const duas = await Promise.all([passagem(), passagem()]);
  assert.deepEqual(duas.map((r) => !!r.skipped).sort(), [false, true]);
  assert.equal((await passagem()).skipped, true);
  assert.equal(avisos.length, 1);
  assert.equal((await t.sql("SELECT count(*)::int AS n FROM admin_audit_log"))[0].n, 1);
});

test("de hora a hora lê só as mais recentes; a noite lê todas", async () => {
  t.google.por(...Array.from({ length: 120 }, (_, i) => ({ reviewId: `r-${i}`, autor: "Rui", estrelas: "FOUR", texto: "Bom." })));
  const leituras = () => t.google.pedidos.filter((p) => p.endsWith("/reviews")).length;
  assert.equal((await passagem()).imported, 50);
  assert.equal(leituras(), 1);
  assert.equal((await reviewSyncService.syncAllConnectedPlatforms()).total, 70);
  assert.equal(leituras(), 4);
});

test("quem não é o agendador não corre nada", async () => {
  assert.equal((await POST(pedido("outra-coisa"))).status, 400);
  assert.equal((await t.sql("SELECT count(*)::int AS n FROM admin_audit_log"))[0].n, 0);
});

test("respostas automáticas à espera: no máximo um email por dia, por mais passagens que haja", async () => {
  const executar = automationService.executeAutomation;
  automationService.executeAutomation = async () => [{ action: "auto_respond", generated: true, response: "Obrigado!", ruleName: "5 estrelas" }] as any;
  await t.sql("UPDATE users SET credits = 10 WHERE id = 1");
  try {
    t.google.por(joana);
    await passagem();
    t.google.por({ ...joana, reviewId: "nova-2" });
    await umaHoraDepois();
    await passagem();
  } finally { automationService.executeAutomation = executar; }
  assert.equal((await t.sql("SELECT count(*)::int AS n FROM responses"))[0].n, 2);
  assert.deepEqual(emails.map((e) => e.subject), ["1 resposta automática à espera de aprovação"]);
});

test("backoffice: mostra a última execução de cada agendamento e não enche a auditoria com as de hora a hora", async () => {
  const [{ default: express }, { default: backoffice }] = await Promise.all([import("express"), import("../server/routes/backoffice.ts")]);
  const app = express();
  app.use("/api/backoffice", backoffice);
  const servidor = app.listen(0, "127.0.0.1");
  await new Promise((r) => servidor.once("listening", r));
  const ver = async (caminho: string, conta: number) => {
    const r = await rede(`http://127.0.0.1:${(servidor.address() as any).port}/api/backoffice${caminho}`, { headers: { "x-conta": String(conta) } });
    return { status: r.status, corpo: await r.json() };
  };
  await t.sql("UPDATE users SET is_admin = (id = 2)");
  await t.sql(`INSERT INTO admin_audit_log (action, details, created_at) VALUES ('cron_sync', '{"ok":true,"imported":4}', now() - interval '9 hours'),
    ('cron_sync', '{"ok":false}', now() - interval '33 hours'), ('hourly_sync', '{"ok":true,"imported":1}', now() - interval '2 hours'), ('hourly_sync', '{"ok":true,"imported":2}', now() - interval '1 hour')`);
  try {
    assert.equal((await ver("/cron-runs", 1)).status, 403, "só para operadores");
    assert.deepEqual((await ver("/cron-runs", 2)).corpo.map((r: any) => [r.action, r.details.imported]), [["cron_sync", 4], ["hourly_sync", 2]]);
    assert.deepEqual((await ver("/audit", 2)).corpo.map((r: any) => r.action), ["cron_sync", "cron_sync"]);
  } finally {
    servidor.closeAllConnections(); servidor.close();
    await t.sql("UPDATE users SET is_admin = false");
  }
});
