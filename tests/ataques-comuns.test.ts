// 30/12/2026: os ataques mais comuns a apps feitas com IA, um a um, contra a app inteira. A regra é sempre a mesma:
// o que o navegador ou o telemóvel dizem não conta. Preço, plano, papel e posse decidem-se no servidor.
import { test, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { arrancarApp } from "./setup/app-inteira.ts";

const app = await arrancarApp();
after(app.fechar);
await app.conta(1, "trial", { credits: 3 });
await app.conta(2, "pro");
await app.conta(3, "pro", { stripe_customer_id: "cus_3" });
await app.sql("INSERT INTO establishments (id, user_id, name) VALUES (1, 1, 'O Pátio'), (2, 2, 'A Outra')");
await app.sql("INSERT INTO reviews (id, establishment_id, platform, author_name, review_text, rating) VALUES (20, 2, 'google', 'Ana', 'Muito bom', 5)");
await app.sql("INSERT INTO responses (id, review_id, user_id, response_text) VALUES (200, 20, 2, 'Obrigado')");
beforeEach(() => { app.stripe.chamadas.length = 0; app.stripe.emBaixo = false; });
const eu = async () => (await app.sql("SELECT * FROM users WHERE id = 1"))[0];

test("escrever /admin: um cliente não abre nada do backoffice", async () => {
  for (const c of ["me", "overview", "customers", "customers/2", "audit", "ai-usage", "app-errors"]) {
    assert.equal((await app.pedir(null, "GET", `/api/backoffice/${c}`)).status, 401, c);
    assert.equal((await app.pedir(1, "GET", `/api/backoffice/${c}`)).status, 403, c);
  }
  assert.equal((await app.pedir(1, "POST", "/api/backoffice/customers/1/credits", { amount: 1000 })).status, 403);
  assert.equal((await app.pedir(1, "POST", "/api/backoffice/customers/1/plan", { plan: "agency" })).status, 403);
});

test("trocar o número no endereço: ninguém lê nem muda o que é de outra conta", async () => {
  assert.equal((await app.pedir(1, "POST", "/api/responses/200/accept", {})).status, 403);
  assert.equal((await app.pedir(1, "POST", "/api/responses/200/discard", {})).status, 403);
  assert.equal((await app.pedir(1, "POST", "/api/inbox/20/publish", {})).status >= 400, true);
  assert.equal((await app.pedir(1, "POST", "/api/business-profile", { establishmentId: 2, name: "Meu" })).status, 404);
  assert.equal((await app.pedir(1, "GET", "/api/business-profile?establishmentId=2")).corpo || null, null);
  assert.equal(JSON.stringify((await app.pedir(1, "GET", "/api/inbox?establishmentId=2")).corpo).includes("Muito bom"), false);
  const [r] = await app.sql("SELECT response_text, approval_status FROM responses WHERE id = 200");
  assert.deepEqual([r.response_text, r.approval_status], ["Obrigado", "pending"]);
});

test("mudar o preço ou pedir quantidades negativas: vai sempre o nosso preço, uma vez", async () => {
  const r = await app.pedir(1, "POST", "/api/billing/create-checkout-session", { planId: "pro", amount: 1, price: "price_barato", quantity: -1, unit_amount: 100 });
  assert.equal(r.status, 200);
  const [{ args: [compra] }] = app.stripe.chamadas.filter((c) => c.nome === "checkout.sessions.create");
  assert.deepEqual(compra.line_items, [{ price: "price_x", quantity: 1 }]);
  assert.equal(compra.client_reference_id, "1");
  assert.equal((await app.pedir(1, "POST", "/api/billing/create-checkout-session", { planId: "gratis" })).status, 400);
});

test("fingir que pagou: um aviso sem a assinatura da Stripe não dá plano nenhum", async () => {
  const aviso = JSON.stringify({ id: "evt_falso", type: "checkout.session.completed", data: { object: { client_reference_id: "1", customer: "cus_x", metadata: { app: "responder-ja" } } } });
  for (const assinatura of [undefined, "t=1,v1=00"]) {
    const r = await app.pedir(null, "POST", "/api/billing/webhook", aviso, assinatura ? { "stripe-signature": assinatura } : {});
    assert.equal(r.status, 400);
  }
  assert.equal((await eu()).subscription_plan, "trial");
});

test("comprar duas vezes: uma conta só tem uma subscrição e um pagamento aberto", async () => {
  const comprar = (conta: number) => app.pedir(conta, "POST", "/api/billing/create-checkout-session", { planId: "pro" });
  const portal = "https://billing.stripe.com/p/session/x";
  // Quem manda é a Stripe: mesmo sem nada gravado na nossa base, uma subscrição viva, parada ou por pagar vai para o portal.
  await app.sql("UPDATE users SET stripe_subscription_id = NULL, subscription_status = NULL WHERE id = 3");
  for (const status of ["active", "past_due", "incomplete", "unpaid", "paused"]) {
    app.stripe.subscricoes.set("sub_3", { id: "sub_3", customer: "cus_3", status, metadata: { app: "responderja" } });
    assert.equal((await comprar(3)).corpo.url, portal, status);
  }
  assert.equal(app.stripe.chamadas.some((c) => c.nome === "checkout.sessions.create"), false);
  // Uma subscrição acabada, ou de outro produto da mesma conta Stripe, não impede a compra, mesmo com um número antigo na base.
  await app.sql("UPDATE users SET stripe_subscription_id = 'sub_antiga' WHERE id = 3");
  app.stripe.subscricoes.set("sub_3", { id: "sub_3", customer: "cus_3", status: "canceled", metadata: { app: "responderja" } });
  app.stripe.subscricoes.set("sub_x", { id: "sub_x", customer: "cus_3", status: "active", metadata: { app: "outra" } });
  assert.equal((await comprar(3)).corpo.url, "https://checkout.stripe.com/x");
  // Cliente novo com dois separadores: o mesmo cliente na Stripe, e só o último pagamento fica por pagar.
  app.stripe.pagamentos.length = 0;
  await app.sql("UPDATE users SET stripe_customer_id = NULL WHERE id = 1");
  await comprar(1); await comprar(1);
  assert.equal((await eu()).stripe_customer_id, "cus_novo");
  assert.deepEqual(app.stripe.pagamentos.map((s) => s.status), ["expired", "open"]);
  assert.equal(app.stripe.chamadas.filter((c) => c.nome === "customers.create").length, 1);
});

test("fazer-se administrador ou dar-se créditos: os campos a mais são ignorados", async () => {
  const antes = await eu();
  const extra = { isAdmin: true, isSuperAdmin: true, role: "admin", credits: 9999, selectedPlan: "agency", subscriptionPlan: "agency", userId: 2, plan: "agency" };
  await app.pedir(1, "POST", "/api/business-profile", { establishmentId: 1, name: "O Pátio", ...extra });
  await app.pedir(1, "PATCH", "/api/account/preferences", extra);
  const depois = await eu();
  for (const campo of ["is_admin", "is_super_admin", "role", "credits", "selected_plan", "subscription_plan"]) assert.deepEqual(depois[campo], antes[campo], campo);
  assert.equal((await app.sql("SELECT user_id FROM establishments WHERE id = 1"))[0].user_id, 1);
  assert.equal((await app.pedir(1, "GET", "/api/inbox", undefined, { "X-View-As": "2" })).status, 403);
});

test("gastar o mesmo crédito muitas vezes ao mesmo tempo: só conta uma", async () => {
  await app.sql("UPDATE users SET credits = 1 WHERE id = 1");
  for (let i = 0; i < 8; i++) await app.sql("INSERT INTO responses (id, user_id, response_text) VALUES ($1, 1, 'Obrigado')", [300 + i]);
  const r = await Promise.all(Array.from({ length: 8 }, (_, i) => app.pedir(1, "POST", `/api/responses/${300 + i}/accept`, {})));
  assert.equal(r.filter((x) => x.status === 200).length, 1);
  assert.equal((await eu()).credits, 0);
});

test("perguntas à base de dados escondidas nos filtros, e código num nome", async () => {
  for (const mau of ["' OR '1'='1", "1; DROP TABLE users;--", "%27%20UNION%20SELECT%20*%20FROM%20users--"]) {
    const r = await app.pedir(1, "GET", `/api/inbox?status=${encodeURIComponent(mau)}&platform=${encodeURIComponent(mau)}&rating=${encodeURIComponent(mau)}`);
    assert.ok(r.status < 500, `${mau}: ${r.status}`);
    assert.equal(JSON.stringify(r.corpo).includes("Muito bom"), false);
  }
  assert.equal((await app.sql("SELECT count(*)::int AS n FROM users"))[0].n, 3);
  const nome = "<script>alert(1)</script>";
  const r = await app.pedir(1, "POST", "/api/business-profile", { establishmentId: 1, name: nome });
  // Segue como texto dentro de JSON, e nenhum navegador o pode tratar como página.
  assert.match(String(r.cabecalhos.get("content-type")), /application\/json/);
  assert.equal(r.cabecalhos.get("x-content-type-options"), "nosniff");
});

test("uma «fotografia» que não é fotografia fica à porta", async () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]).toString("base64");
  const falsa = Buffer.from("<svg onload=alert(1)>").toString("base64");
  const reporte = (contentType: string, dataBase64: string) => app.pedir(2, "POST", "/api/incidents", { description: "O botão não responde.", attachments: [{ filename: "ecra.png", contentType, dataBase64 }] });
  for (const [tipo, dados] of [["image/png", falsa], ["image/jpeg", png], ["image/svg+xml", falsa], ["text/html", falsa]]) assert.equal((await reporte(tipo, dados)).status, 400, tipo);
  assert.equal((await reporte("image/png", png)).status, 200);
  assert.equal((await app.pedir(2, "POST", "/api/complaints/paper/read", { image: falsa, mimeType: "image/png" })).status, 400);
});

test("um erro da Stripe não mostra pormenores internos", async () => {
  app.stripe.emBaixo = true;
  const r = await app.pedir(1, "POST", "/api/billing/create-checkout-session", { planId: "pro" });
  assert.equal(r.status, 500);
  assert.equal(JSON.stringify(r.corpo).includes("indisponível"), false);
});
