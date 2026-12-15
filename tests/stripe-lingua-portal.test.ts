// Páginas do Stripe (pagamento e portal do cliente) na língua da app, e o portal sem devolver
// ao navegador a mensagem interna do erro do Stripe.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripeLocale } from "../server/services/billing-logic.ts";
import { requestLang } from "../server/i18n/messages.ts";

const billingRoutes = readFileSync(new URL("../server/routes/billing.ts", import.meta.url), "utf8");

const block = (start: string, end: string) => {
  const i = billingRoutes.indexOf(start);
  assert.ok(i >= 0, `não encontrei ${start}`);
  const j = billingRoutes.indexOf(end, i + start.length);
  return billingRoutes.slice(i, j < 0 ? undefined : j);
};

describe("stripeLocale", () => {
  test("português, inglês e espanhol", () => {
    assert.equal(stripeLocale("pt"), "auto"); // "pt" no Checkout seria português do Brasil
    assert.equal(stripeLocale("en"), "en");
    assert.equal(stripeLocale("es"), "es");
  });
  test("nunca devolve \"pt\", que no Checkout mostra português do Brasil", () => {
    for (const v of ["pt", "pt-PT", "pt-BR", undefined]) assert.notEqual(stripeLocale(v), "pt");
  });
  test("qualquer outro valor fica na língua do navegador", () => {
    for (const v of [undefined, null, "", "fr", "pt-BR", 1]) assert.equal(stripeLocale(v), "auto");
  });
  test("segue o cabeçalho X-RJ-Lang que a app envia", () => {
    assert.equal(stripeLocale(requestLang({ "x-rj-lang": "es" })), "es");
    assert.equal(stripeLocale(requestLang({ "x-rj-lang": "en" })), "en");
    assert.equal(stripeLocale(requestLang({})), "auto");
  });
});

describe("rotas do Stripe", () => {
  const portal = block('app.post("/api/billing/portal"', "app.get(");
  const checkout = block('app.post("/api/billing/create-checkout-session"', "app.get(");

  test("o portal do cliente abre na língua da app", () => {
    assert.match(portal, /billingPortal\.sessions\.create\(\{[\s\S]*locale: stripeLocale\(requestLang\(req\.headers\)\)/);
  });
  test("o pagamento abre na língua da app", () => {
    assert.match(checkout, /checkout\.sessions\.create\(\{[\s\S]*locale: stripeLocale\(requestLang\(req\.headers\)\)/);
  });
  test("o erro do portal não devolve a mensagem interna do Stripe", () => {
    assert.doesNotMatch(portal, /detail:/);
    assert.doesNotMatch(portal, /res\.status\(\d+\)\.json\(\{[^}]*error\?\.message/);
  });
});
