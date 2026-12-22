// Percurso do dinheiro com os avisos do Stripe (22/12/2026): comprar, renovar, falhar e cancelar.
import { test, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { arrancar } from "./setup/pagamentos-api.ts";

const t = await arrancar();
after(t.fechar);
beforeEach(t.limpar);

const em = (dias: number) => Math.floor(Date.now() / 1000) + dias * 86400;
// Formato atual da API do Stripe (desde 2025-03-31): o período está nos items e a subscrição da fatura em `parent`.
const subscricao = (extra: any = {}) => ({
  id: "sub_1", object: "subscription", customer: "cus_ana", status: "active", cancel_at_period_end: false,
  metadata: { app: "responderja", userId: "1", planId: "pro" },
  items: { data: [{ price: { id: "price_live_pro", lookup_key: "rj_profissional_mensal" }, current_period_start: em(0), current_period_end: em(30) }] },
  ...extra,
});
const checkout = (extra: any = {}) => ({ id: "cs_1", object: "checkout.session", customer: "cus_ana", subscription: "sub_1", client_reference_id: "1", metadata: { app: "responderja", userId: "1", planId: "pro" }, ...extra });
const comprar = async () => { t.stripe.subscricoes.set("sub_1", subscricao()); return t.aviso("checkout.session.completed", checkout()); };

test("compra: o plano fica ativo com as respostas do mês, e o mesmo aviso repetido não faz nada", async () => {
  t.stripe.subscricoes.set("sub_1", subscricao());
  assert.equal((await t.aviso("checkout.session.completed", checkout(), "evt_compra")).status, 200);
  const ana = await t.conta(1);
  assert.deepEqual([ana.subscription_plan, ana.credits, ana.stripe_customer_id, ana.subscription_status], ["pro", 150, "cus_ana", "active"]);
  assert.deepEqual((await t.aviso("checkout.session.completed", checkout(), "evt_compra")).corpo, { received: true, duplicate: true });
  assert.deepEqual(await t.eventos(), [{ id: "evt_compra", type: "checkout.session.completed", status: "processed", error: null }]);
});

test("renovação falhada: o cliente recebe o email e o plano mantém-se enquanto o Stripe volta a tentar", async () => {
  await comprar();
  t.stripe.subscricoes.set("sub_1", subscricao({ status: "past_due" }));
  const fatura = { id: "in_1", object: "invoice", customer: "cus_ana", parent: { type: "subscription_details", subscription_details: { subscription: "sub_1" } } };
  assert.equal((await t.aviso("invoice.payment_failed", fatura)).status, 200);
  assert.equal(t.emails.length, 1, "o cliente não foi avisado de que o cartão falhou");
  assert.match(JSON.stringify(t.emails[0]), /ana@exemplo\.pt/);
  const ana = await t.conta(1);
  assert.deepEqual([ana.subscription_plan, ana.subscription_status], ["pro", "past_due"]);
  // Formato antigo (avisos com uma versão da API anterior a 2025-03-31): continua a funcionar.
  assert.equal((await t.aviso("invoice.payment_failed", { id: "in_2", object: "invoice", customer: "cus_ana", subscription: "sub_1" })).status, 200);
  assert.equal(t.emails.length, 2);
});

test("cancelamento: a conta passa ao plano Gratuito", async () => {
  await comprar();
  assert.equal((await t.aviso("customer.subscription.deleted", subscricao({ status: "canceled" }))).status, 200);
  const ana = await t.conta(1);
  assert.deepEqual([ana.subscription_plan, ana.stripe_subscription_id, ana.subscription_status], ["trial", null, "canceled"]);
});

test("avisos de outros produtos da mesma conta Stripe não tocam nas contas do Responder Já", async () => {
  // A conta Stripe é partilhada com outros produtos, que podem usar os mesmos nomes: utilizador 1, plano «pro».
  const doutro = subscricao({ id: "sub_outro", customer: "cus_outro", metadata: { userId: "1", planId: "pro" }, items: { data: [{ price: { id: "price_outro", lookup_key: "playroom_pro" }, current_period_start: em(0), current_period_end: em(30) }] } });
  t.stripe.subscricoes.set("sub_outro", doutro);
  const antes = await t.conta(1);
  const respostas = [
    await t.aviso("checkout.session.completed", { id: "cs_2", object: "checkout.session", customer: "cus_outro", subscription: "sub_outro", client_reference_id: "1", metadata: { userId: "1", planId: "pro" } }),
    await t.aviso("customer.subscription.created", doutro),
    await t.aviso("customer.subscription.updated", doutro),
    await t.aviso("customer.subscription.deleted", doutro),
  ];
  assert.deepEqual(respostas.map((r) => r.status), [200, 200, 200, 200]); // com erros repetidos, o Stripe desliga o endereço
  assert.deepEqual(await t.conta(1), antes);
});

test("subscrição de um cliente nosso com um preço que não conhecemos: falha e fica registada, não passa em silêncio", async () => {
  await comprar();
  const r = await t.aviso("customer.subscription.updated", subscricao({ id: "sub_mao", metadata: {}, items: { data: [{ price: { id: "price_feito_a_mao" } }] } }));
  assert.equal(r.status, 500);
  assert.match((await t.eventos()).find((e: any) => e.status === "failed").error, /Preço desconhecido/);
});

test("um aviso com assinatura errada é recusado", async () => {
  assert.equal((await t.aviso("checkout.session.completed", checkout(), "evt_x", "whsec_outro")).status, 400);
  assert.deepEqual(await t.eventos(), []);
});

test("checkout: leva a marca do Responder Já; os códigos promocionais ligam-se à parte do IVA", async () => {
  const abrir = async () => { assert.equal((await t.pedir(1, "/api/billing/create-checkout-session", { planId: "pro" })).status, 200); return t.stripe.checkouts.at(-1); };
  const normal = await abrir();
  assert.equal(normal.metadata.app, "responderja");
  assert.equal(normal.subscription_data.metadata.app, "responderja");
  assert.equal("allow_promotion_codes" in normal, false);
  process.env.STRIPE_PROMO_CODES = "true";
  const comCodigo = await abrir();
  assert.equal(comCodigo.allow_promotion_codes, true);
  assert.equal("automatic_tax" in comCodigo, false); // com IVA isento, o Stripe recusava o checkout
});
