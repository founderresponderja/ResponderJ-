// Backoffice: mudar o plano de um cliente dá-lhe as respostas desse plano. Até 25/12/2026 mudava só o nome do plano e o
// cliente ficava com as 15 do Gratuito (e parava à 15.ª). App inteira a correr; dados inventados.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { arrancarApp } from "./setup/app-inteira.ts";

const CLIENTE = 1, OPERADOR = 9;
let app: Awaited<ReturnType<typeof arrancarApp>>;
before(async () => {
  app = await arrancarApp();
  await app.conta(CLIENTE, "trial");
  await app.conta(OPERADOR, "trial", { is_admin: true, is_super_admin: true });
  await app.sql("UPDATE users SET credits = 3, credits_used_this_period = 12 WHERE id = $1", [CLIENTE]);
});
after(() => app.fechar());
const acao = (qual: string, corpo: object) => app.pedir(OPERADOR, "POST", `/api/backoffice/customers/${CLIENTE}/${qual}`, { reason: "Teste", ...corpo });
const naTabela = async () => {
  const c = (await app.pedir(OPERADOR, "GET", "/api/backoffice/customers")).corpo.find((x: any) => x.id === CLIENTE);
  return [c.plan, c.credits, c.creditsUsedThisPeriod];
};

test("mudar o plano dá as respostas do plano, e a tabela mostra-as", async () => {
  for (const [plano, respostas] of [["agency", 500], ["pro", 150], ["starter", 50], ["trial", 15]] as const) {
    const r = await acao("plan", { plan: plano });
    assert.deepEqual([r.status, r.corpo.credits], [200, respostas], plano);
    assert.deepEqual(await naTabela(), [plano, respostas, 0]);
  }
});

test("o mesmo plano só muda a data: não apaga o que se deu à parte nem o que se gastou, e completa o que faltar", async () => {
  await acao("plan", { plan: "starter" }); await acao("plan", { plan: "pro" });
  await acao("credits", { delta: 300 });
  await app.sql("UPDATE users SET credits = credits - 20, credits_used_this_period = 20 WHERE id = $1", [CLIENTE]);
  assert.equal((await acao("plan", { plan: "pro", until: new Date(Date.now() + 60 * 86400000).toISOString() })).corpo.credits, 430);
  assert.deepEqual(await naTabela(), ["pro", 430, 20]);
  assert.equal((await acao("plan", { plan: "agency" })).corpo.credits, 800, "plano novo mais o bónus deste período");
  // As contas mudadas antes da correção: plano certo, 15 respostas.
  await app.sql("DELETE FROM credit_transactions; ");
  await app.sql("UPDATE users SET credits = 15, credits_used_this_period = 0 WHERE id = $1", [CLIENTE]);
  assert.equal((await acao("plan", { plan: "agency" })).corpo.credits, 500);
});

test("piloto: um plano dado por vários meses renova as respostas todos os meses, no mesmo dia, até à data de fim", async () => {
  const { renewFreePlans } = await import("../server/services/free-plan-renewal.ts");
  await acao("plan", { plan: "trial" });
  await acao("plan", { plan: "pro", until: new Date(Date.now() + 200 * 86400000).toISOString() });
  const gasta = (inicio: string) => app.sql(`UPDATE users SET credits = 2, credits_used_this_period = 148, current_period_start = now() - interval '${inicio}' WHERE id = $1`, [CLIENTE]);
  const inicio = async () => (await app.sql("SELECT (now()::date - current_period_start::date) AS dias FROM users WHERE id = $1", [CLIENTE]))[0].dias;
  await gasta("20 days");
  assert.equal((await renewFreePlans()).given, 0, "ainda dentro do mês");
  await gasta("1 month 2 days");
  assert.equal((await renewFreePlans()).given, 1);
  assert.deepEqual(await naTabela(), ["pro", 150, 0]);
  assert.ok(Math.abs(await inicio() - 2) <= 1, "conta do dia em que começou, não de hoje");
  assert.equal((await renewFreePlans()).given, 0, "uma vez por mês");
  // Quem paga renova pelo Stripe; administradores e demonstrações ficam como estão; passada a data, passa ao Gratuito.
  await gasta("2 months");
  for (const campo of ["stripe_subscription_id = 'sub_x'", "is_admin = true", "is_sandbox = true"]) {
    await app.sql(`UPDATE users SET ${campo} WHERE id = $1`, [CLIENTE]);
    assert.equal((await renewFreePlans()).given, 0, campo);
    await app.sql("UPDATE users SET stripe_subscription_id = NULL, is_admin = false, is_sandbox = false WHERE id = $1", [CLIENTE]);
  }
  await app.sql("UPDATE users SET current_period_end = now() - interval '1 hour' WHERE id = $1", [CLIENTE]);
  const fim = await renewFreePlans();
  assert.deepEqual([fim.given, (await naTabela())[0]], [0, "trial"]);
});

test("com subscrição paga, o plano muda-se no Stripe", async () => {
  await app.sql("UPDATE users SET stripe_subscription_id = 'sub_teste' WHERE id = $1", [CLIENTE]);
  const antes = await naTabela();
  assert.equal((await acao("plan", { plan: "starter" })).status, 409);
  assert.deepEqual(await naTabela(), antes);
  await app.sql("UPDATE users SET stripe_subscription_id = NULL WHERE id = $1", [CLIENTE]);
});

test("ajustar créditos soma ao que há, e vê-se logo", async () => {
  await acao("plan", { plan: "trial" }); await acao("plan", { plan: "pro" });
  assert.equal((await acao("credits", { delta: 10 })).corpo.credits, 160);
  assert.equal((await acao("credits", { delta: -60 })).corpo.credits, 100);
  assert.deepEqual(await naTabela(), ["pro", 100, 0]);
  const [registo] = await app.sql("SELECT details FROM admin_audit_log WHERE action = 'customer_plan' ORDER BY id DESC LIMIT 1");
  assert.deepEqual([registo.details.credits, registo.details.before.credits], [150, 15]);
});
