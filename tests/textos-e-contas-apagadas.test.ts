// 30/12/2026 (decisões do Luís): gerar não gasta créditos, mas um mês tem no máximo 3 textos por cada resposta do plano; e apagar
// uma conta Gratuita e voltar a criá-la com o mesmo email continua o mês, em vez de dar 15 respostas novas.
import { test, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { arrancarApp } from "./setup/app-inteira.ts";
import { PLANS, TEXTS_PER_RESPONSE, monthlyCycleStart } from "../shared/plans.ts";

const app = await arrancarApp();
after(app.fechar);
const { textLimit } = await import("../server/services/text-quota.ts");
const { mailboxOf, DELETED_ACCOUNT_DAYS } = await import("../server/services/deleted-accounts.ts");
const { runRetention } = await import("../server/services/retention.ts");
const { automationService } = await import("../server/services/automation-service.ts");
beforeEach(async () => { await app.sql("DELETE FROM daily_usage"); app.ia.pedidos.length = 0; app.ia.responder = null; });

let n = 0;
const ip = () => ({ "X-Forwarded-For": `198.51.${100 + Math.floor(++n / 250)}.${(n % 250) + 1}` });
const gerar = (conta: number, c: Record<string, string> = {}) => app.pedir(conta, "POST", "/api/generate-response", { originalMessage: "Muito bom", platform: "google" }, { ...ip(), ...c });
const usados = async (conta: number) => Number((await app.sql("SELECT sum(used) AS used FROM daily_usage WHERE key LIKE $1", [`ciclo:textos:${conta}:%`]))[0]?.used || 0);
/** Como se a conta já tivesse gerado `total` textos neste mês. */
const jaGerou = async (conta: number, total: number) => {
  const [u] = await app.sql(`SELECT id, credits, credits_used_this_period AS "creditsUsedThisPeriod", current_period_start AS "currentPeriodStart", subscription_plan AS "subscriptionPlan" FROM users WHERE id = $1`, [conta]);
  const limite = textLimit(u as any);
  await app.sql("INSERT INTO daily_usage (day, key, used) VALUES ($1::date, $2, $3) ON CONFLICT (day, key) DO UPDATE SET used = $3", [limite.since, `ciclo:${limite.key}`, total]);
  return limite.max;
};
const MES = { current_period_start: new Date(Date.now() - 5 * 86_400_000), current_period_end: new Date(Date.now() + 20 * 86_400_000), credits_used_this_period: 0 };

test("textos: 3 por cada resposta do plano, a contar com os já aceites e com os bónus", () => {
  const max = (u: any) => textLimit({ id: 1, currentPeriodStart: new Date("2026-12-10T10:00:00Z"), ...u }, new Date("2026-12-30T10:00:00Z")).max;
  for (const p of ["trial", "starter", "pro", "agency"] as const) {
    assert.equal(max({ subscriptionPlan: p, credits: PLANS[p].monthlyResponses, creditsUsedThisPeriod: 0 }), 3 * PLANS[p].monthlyResponses, p);
  }
  assert.equal(max({ subscriptionPlan: "trial", credits: 5, creditsUsedThisPeriod: 10 }), 45, "aceitar não muda o máximo");
  assert.equal(max({ subscriptionPlan: "pro", credits: 200, creditsUsedThisPeriod: 0 }), 600, "50 respostas dadas à parte também contam");
  assert.equal(TEXTS_PER_RESPONSE, 3, "se mudar, mudar também os Termos e a mensagem");
});

test("textos: o mês começa no dia do plano, também nos anuais e nos meses curtos", () => {
  const dia = (inicio: string | null, agora: string) => monthlyCycleStart(inicio, new Date(agora)).toISOString().slice(0, 10);
  assert.equal(dia("2026-12-10T10:00:00Z", "2026-12-30T10:00:00Z"), "2026-12-10");
  assert.equal(dia("2026-03-10T10:00:00Z", "2026-12-30T10:00:00Z"), "2026-12-10", "plano anual");
  assert.equal(dia("2026-03-31T10:00:00Z", "2027-02-28T12:00:00Z"), "2027-02-28");
  assert.equal(dia("2026-03-31T10:00:00Z", "2027-02-28T09:00:00Z"), "2027-01-31");
  assert.equal(dia("2026-11-15T10:00:00Z", "2027-01-03T10:00:00Z"), "2026-12-15", "passagem de ano");
  assert.equal(dia(null, "2026-12-30T10:00:00Z"), "2026-12-01");
  // O Gratuito fica no mesmo mês até renovar mesmo: senão, tinha textos novos sem respostas novas.
  const livre = { id: 1, subscriptionPlan: "trial", credits: 1, currentPeriodStart: new Date("2026-11-29T10:00:00Z") };
  assert.equal(textLimit(livre, new Date("2026-12-30T10:00:00Z")).since, "2026-11-29");
});

test("textos: passado o máximo não se gera nem se refaz, mas aceita-se o que já existe", async () => {
  await app.conta(1, "starter", { ...MES, credits: 50 });
  assert.equal(await jaGerou(1, 148), 150);
  const r = await gerar(1);
  assert.equal(r.status, 200);
  assert.equal((await app.pedir(1, "POST", `/api/responses/${r.corpo.id}/regenerate`, {}, ip())).status, 200, "refazer conta");
  assert.equal(await usados(1), 150);
  const pedidos = app.ia.pedidos.length;
  const cheio = await gerar(1);
  assert.deepEqual([cheio.status, cheio.corpo.code], [429, "text_limit"]);
  assert.match(cheio.corpo.message, /3 por cada resposta do plano/);
  assert.equal((await app.pedir(1, "POST", `/api/responses/${r.corpo.id}/regenerate`, {}, ip())).status, 429);
  assert.match((await gerar(1, { "X-RJ-Lang": "en" })).corpo.message, /3 for each reply in your plan/);
  assert.equal(app.ia.pedidos.length, pedidos, "o pedido recusado não chega à IA");
  assert.equal((await app.pedir(1, "POST", `/api/responses/${r.corpo.id}/accept`, {}, ip())).status, 200);
  assert.equal((await gerar(1)).status, 429, "aceitar não abre espaço para mais textos");
  await app.sql("UPDATE users SET credits = 50, credits_used_this_period = 0, current_period_start = now() WHERE id = 1");
  assert.equal((await gerar(1)).status, 200, "com o mês renovado, volta a gerar");
});

test("textos: um texto que a IA não chegou a escrever não conta, e as outras contas não são afetadas", async () => {
  await app.conta(2, "starter", { ...MES, credits: 50 }); await app.conta(3, "starter", { ...MES, credits: 50 }); await app.conta(6, "trial", { ...MES, credits: 15, is_admin: true });
  const { corpo } = await gerar(2);
  await jaGerou(2, 0);
  app.ia.responder = () => { throw Object.assign(new Error("avaria"), { status: 400 }); };
  assert.equal((await gerar(2)).status, 500);
  assert.equal((await app.pedir(2, "POST", `/api/responses/${corpo.id}/regenerate`, {}, ip())).status, 500);
  assert.equal(await usados(2), 0);
  app.ia.responder = null;
  await jaGerou(2, 150);
  assert.equal((await gerar(2)).status, 429);
  assert.equal((await gerar(3)).status, 200);
  await jaGerou(6, 45);
  assert.equal((await gerar(6)).status, 200, "a administração não tem máximo");
});

test("textos: a extensão gasta do mesmo máximo, três de cada vez", async () => {
  await app.conta(5, "starter", { ...MES, credits: 50 });
  const { corpo } = await app.pedir(5, "POST", "/api/extension/keys", {}, ip());
  const extensao = () => app.pedir(null, "POST", "/api/extension/generate", { reviewText: "Muito bom", platform: "google_maps" }, { Authorization: `Bearer ${corpo.key}`, ...ip() });
  app.ia.responder = () => { throw Object.assign(new Error("avaria"), { status: 400 }); };
  assert.ok((await extensao()).status >= 500);
  assert.equal(await usados(5), 0, "sem textos, não conta");
  app.ia.responder = null;
  const r = await extensao();
  assert.deepEqual([r.status, r.corpo.variations?.length, r.corpo.creditsRemaining], [200, 3, 49]);
  assert.equal(await usados(5), 3);
  await jaGerou(5, 148);
  const cheio = await extensao();
  assert.deepEqual([cheio.status, cheio.corpo.code], [429, "text_limit"], "só cabiam mais dois");
  assert.equal(Number((await app.sql("SELECT credits FROM users WHERE id = 5"))[0].credits), 49, "a recusa não gasta crédito");
});

test("textos: quem desce de plano a meio do mês continua a poder usar as respostas que lhe restam", async () => {
  await app.conta(7, "agency", { ...MES, credits: 380, credits_used_this_period: 120 });
  await jaGerou(7, 460);
  await app.sql("UPDATE users SET subscription_plan = 'pro', selected_plan = 'pro', credits = 30 WHERE id = 7");
  assert.equal((await gerar(7)).status, 200);
});

test("textos: as respostas automáticas contam, e param no mesmo máximo", async () => {
  await app.conta(4, "pro", { ...MES, credits: 150 });
  await app.sql("INSERT INTO establishments (id, user_id, name) VALUES (40, 4, 'O Pátio')");
  await app.sql(`INSERT INTO automation_rules (user_id, name, platform, trigger, action, is_active) VALUES (4, 'Cinco estrelas', 'google', '{"type":"rating","condition":"equals","value":"5"}', '{"type":"auto_respond","template":"Obrigado!"}', true)`);
  const avaliacao = (id: number, estrelas: number) => app.sql("INSERT INTO reviews (id, establishment_id, platform, author_name, rating, review_text, kind, created_at) VALUES ($1, 40, 'google', 'Ana', $2, 'Bom', 'avaliacao', now())", [id, estrelas]);
  await avaliacao(401, 5); await avaliacao(402, 2);
  assert.equal((await automationService.processNewReviewsBatch()).generated, 1);
  assert.equal(await usados(4), 1, "a avaliação sem regra não conta");
  const { storage } = await import("../server/storage.ts");
  const gravar = storage.createAiResponse;
  storage.createAiResponse = async () => { throw new Error("base em baixo"); };
  await avaliacao(404, 5);
  assert.equal((await automationService.processNewReviewsBatch()).failed, 1);
  storage.createAiResponse = gravar;
  assert.equal(await usados(4), 1, "um erro devolve o texto");
  await jaGerou(4, 450);
  const lote = await automationService.processNewReviewsBatch();
  assert.deepEqual([lote.generated, lote.skippedTexts], [0, 1]);
});

// ---- Contas apagadas -------------------------------------------------------
const EMAIL = "repetente@exemplo.pt";
await app.sql("SELECT setval(pg_get_serial_sequence('users', 'id'), 1000)"); // as contas acima têm números escolhidos à mão
let voltas = 0;
/** Entra pela primeira vez com um login novo (cria a conta) e devolve a linha e a forma de fazer pedidos por ela. */
const entrar = async (email = EMAIL) => {
  const id = `ck9${++voltas}`;
  app.clerk.utilizadores.set(id, { email });
  const pedir = (m: string, u: string, corpo?: any) => app.pedir(null, m, u, corpo, { Authorization: `Bearer sessao:${id}`, ...ip() });
  const eu = (await pedir("GET", "/api/billing/me")).corpo;
  const [linha] = await app.sql("SELECT id, credits, current_period_end FROM users WHERE email = $1", [email]);
  return { id: Number(linha.id), creditos: Number(linha.credits), renova: new Date(linha.current_period_end), eu, pedir, apagar: () => pedir("POST", "/api/account/delete", { confirmEmail: email }) };
};
const dia = (d: Date) => d.toISOString().slice(0, 10);
const marcas = () => app.sql("SELECT key, used, to_char(day, 'YYYY-MM-DD') AS day FROM daily_usage WHERE key LIKE 'conta-apagada:%'");

test("apagar e voltar a criar: continua com as respostas que restavam, até ao dia em que renovavam", async () => {
  const a = await entrar();
  assert.equal(a.creditos, 15);
  await app.sql("UPDATE users SET credits = 4, credits_used_this_period = 11, current_period_end = now() + interval '12 days' WHERE id = $1", [a.id]);
  assert.equal((await a.apagar()).status, 200);
  const [marca] = await marcas();
  assert.equal(marca.used, 4);
  assert.doesNotMatch(marca.key, /repetente|exemplo|@/, "o email não fica guardado");
  await runRetention();
  assert.equal((await marcas()).length, 1, "a limpeza não apaga uma marca que ainda serve");
  const b = await entrar();
  assert.notEqual(b.id, a.id);
  assert.deepEqual([b.eu.creditsUsedThisPeriod, b.eu.creditsTotal], [11, 15], "o menu diz «11 de 15», não «0 de 15»");
  assert.deepEqual([b.creditos, b.eu.creditsRemaining, dia(b.renova)], [4, 4, dia(new Date(Date.now() + 12 * 86_400_000))]);
  // Outra vez, agora sem nenhuma, e com o mesmo correio escrito de outra maneira.
  await app.sql("UPDATE users SET credits = 0, credits_used_this_period = 4 WHERE id = $1", [b.id]);
  assert.equal((await b.apagar()).status, 200);
  const c = await entrar("Repetente+outra@exemplo.pt".toLowerCase());
  assert.equal(c.creditos, 0);
  // No dia da renovação, a marca já não vale e a limpeza apaga-a.
  assert.equal((await c.apagar()).status, 200);
  await app.sql("UPDATE daily_usage SET day = (now() AT TIME ZONE 'UTC')::date WHERE key LIKE 'conta-apagada:%'");
  const d = await entrar();
  assert.equal(d.creditos, 15);
  await runRetention();
  assert.equal((await marcas()).length, 0);
  await app.sql("DELETE FROM users WHERE email = $1", [EMAIL]);
});

test("apagar e voltar a criar: textos copiados sem aceitar também contam", async () => {
  const a = await entrar();
  await jaGerou(a.id, 40); // 15 respostas por aceitar, mas só 5 textos por gerar
  assert.equal((await a.apagar()).status, 200);
  assert.equal((await marcas())[0].used, 2);
  const b = await entrar();
  assert.equal(b.creditos, 2);
  await app.sql("DELETE FROM users WHERE email = $1", [EMAIL]);
});

test("a marca só existe quando é precisa e nunca passa dos 30 dias", async () => {
  const semUso = await entrar();
  await semUso.apagar();
  assert.equal((await marcas()).length, 0, "quem não gastou nada não deixa marca");
  const paga = await entrar();
  await app.sql("UPDATE users SET subscription_plan = 'pro', selected_plan = 'pro', credits = 0 WHERE id = $1", [paga.id]);
  await paga.apagar();
  assert.equal((await marcas()).length, 0, "quem pagava volta ao Gratuito como quem cancela");
  const gasta = await entrar();
  await app.sql("UPDATE users SET credits = 0 WHERE id = $1", [gasta.id]);
  await gasta.apagar();
  const agoraPaga = await entrar();
  assert.equal(agoraPaga.creditos, 0);
  await app.sql("UPDATE users SET subscription_plan = 'starter', selected_plan = 'starter' WHERE id = $1", [agoraPaga.id]);
  await agoraPaga.apagar();
  assert.equal((await marcas()).length, 0, "a marca antiga não castiga quem entretanto pagou");
  const longa = await entrar();
  await app.sql("UPDATE users SET credits = 1, current_period_end = now() + interval '90 days' WHERE id = $1", [longa.id]);
  await longa.apagar();
  const [m] = await marcas();
  assert.equal(DELETED_ACCOUNT_DAYS, 30);
  assert.equal(m.day, dia(new Date(Date.now() + 30 * 86_400_000)));
  assert.equal((await entrar("outra-pessoa@exemplo.pt")).creditos, 15);
});

test("a caixa de correio por trás do endereço", () => {
  for (const e of ["Ana.Sousa@gmail.com", "anasousa+loja@gmail.com", " a.n.a.sousa@googlemail.com "]) assert.equal(mailboxOf(e), "anasousa@gmail.com");
  assert.equal(mailboxOf("ana.sousa+x@exemplo.pt"), "ana.sousa@exemplo.pt", "fora do Gmail os pontos contam");
  assert.notEqual(mailboxOf("ana@exemplo.pt"), mailboxOf("ana@exemplo.com"));
});
