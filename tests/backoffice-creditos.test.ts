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

test("ajustar créditos soma ao que há, e vê-se logo", async () => {
  await acao("plan", { plan: "pro" });
  assert.equal((await acao("credits", { delta: 10 })).corpo.credits, 160);
  assert.equal((await acao("credits", { delta: -60 })).corpo.credits, 100);
  assert.deepEqual(await naTabela(), ["pro", 100, 0]);
  const [registo] = await app.sql("SELECT details FROM admin_audit_log WHERE action = 'customer_plan' ORDER BY id DESC LIMIT 1");
  assert.deepEqual([registo.details.credits, registo.details.before.credits], [150, 15]);
});
