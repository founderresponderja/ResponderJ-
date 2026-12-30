// 30/12/2026: o ecrã, o telemóvel e a extensão podem ser alterados por quem os usa. O plano, o dono de cada coisa e o
// pagamento confirmam-se sempre no servidor. Quem acrescentar uma rota paga ou com um número no endereço junta-a aqui.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { arrancarApp } from "./setup/app-inteira.ts";

const app = await arrancarApp();
after(app.fechar);
await app.conta(1, "pro"); await app.conta(2, "pro"); await app.conta(3, "trial", { credits: 15 }); await app.conta(4, "starter");
await app.conta(5, "agency"); await app.conta(6, "agency"); await app.conta(7, "trial"); await app.conta(8, "trial", { is_admin: true });
await app.agencia(1, 5, [7]); await app.agencia(2, 6, []);
await app.sql("INSERT INTO establishments (id, user_id, name) VALUES (10, 1, 'SEGREDO do um'), (30, 3, 'Gratuito'), (50, 5, 'SEGREDO da agência')");
// Um endereço por pedido, para o limite por minuto não esconder a resposta que interessa.
let n = 0;
const pedir = (conta: number | null, metodo: string, caminho: string, corpo?: any, cabecalhos: Record<string, string> = {}) =>
  app.pedir(conta, metodo, caminho, corpo, { "x-forwarded-for": `198.51.${Math.floor(++n / 250)}.${(n % 250) + 1}`, ...cabecalhos });
const MENTIRA = { plan: "agency", selectedPlan: "agency", subscriptionPlan: "agency", isPremium: true, paid: true, isAdmin: true, isSuperAdmin: true, role: "admin", credits: 9999 };

test("estatísticas: só nos planos que as têm; equipa e administradores continuam a ver", async () => {
  const r = await pedir(3, "GET", "/api/analytics/dashboard");
  assert.equal(r.status, 403);
  assert.equal(r.corpo.code, "FEATURE_UPGRADE_REQUIRED");
  for (const conta of [4, 1, 5, 7, 8]) assert.equal((await pedir(conta, "GET", "/api/analytics/dashboard")).status, 200, `conta ${conta}`);
});

test("Gratuito: dizer que se tem outro plano não abre nada nem muda a conta", async () => {
  const pagas: [string, string, any?][] = [
    ["GET", "/api/analytics/dashboard"], ["GET", "/api/complaints/address"], ["POST", "/api/complaints/paper", { body: "x" }], ["POST", "/api/complaints/paper/read"], ["POST", "/api/complaints/test-connection"],
    ["POST", "/api/social/generate", { idea: "Menu novo", networks: ["instagram"] }], ["POST", "/api/social/image", { prompt: "prato" }], ["POST", "/api/social/carousel"], ["POST", "/api/social/trends"],
    ["POST", "/api/social/translate", { text: "Olá" }], ["POST", "/api/social/media/upload-url", { contentType: "image/png", size: 1000 }], ["PUT", "/api/ai-visibility", { establishmentId: 30, city: "Lisboa", questions: ["Onde comer?"] }],
    ["GET", "/api/agency/overview"], ["POST", "/api/agency/clients", { name: "Novo" }], ["POST", "/api/agency/invite-member", { email: "z@exemplo.pt" }], ["GET", "/api/backoffice/customers"],
  ];
  for (const [m, u, b] of pagas) {
    const r = await pedir(3, m, `${u}${m === "GET" ? "?plan=agency&isAdmin=true" : ""}`, m === "GET" ? undefined : { ...b, ...MENTIRA }, { "X-Plan": "agency" });
    assert.ok([402, 403].includes(r.status), `${m} ${u}: ${r.status}`);
  }
  for (const [m, u] of [["POST", "/api/business-profile"], ["PATCH", "/api/account/preferences"]]) await pedir(3, m, u, { name: "Gratuito", ...MENTIRA });
  assert.deepEqual(await app.sql("SELECT subscription_plan, selected_plan, credits, is_admin, is_super_admin FROM users WHERE id = 3"),
    [{ subscription_plan: "trial", selected_plan: "trial", credits: 15, is_admin: false, is_super_admin: false }]);
});

test("trocar o número no endereço não mostra nem muda o que é de outra conta", async () => {
  const [av] = await app.sql("INSERT INTO reviews (establishment_id, platform, author_name, rating, review_text, external_id) VALUES (10, 'google', 'SEGREDO', 5, 'SEGREDO', 'x1') RETURNING id");
  const [rs] = await app.sql("INSERT INTO responses (review_id, user_id, response_text, approval_status) VALUES ($1, 1, 'SEGREDO', 'pending') RETURNING id", [av.id]);
  const [rc] = await app.sql("INSERT INTO complaints (establishment_id, user_id, source, body, consumer_name) VALUES (10, 1, 'livro_papel', 'SEGREDO', 'SEGREDO') RETURNING id");
  const [cr] = await app.sql(`INSERT INTO social_generations (user_id, kind, result) VALUES (1, 'carousel', '{"slides":[{"title":"SEGREDO"}]}') RETURNING id`);
  const [ch] = await app.sql("INSERT INTO extension_keys (user_id, key_hash, last_four) VALUES (1, 'h', 'abcd') RETURNING id");
  await app.sql("INSERT INTO social_platform_connections (user_external_id, user_id, establishment_id, platform, status) VALUES ('ck1', 1, 10, 'google', 'connected')");
  const alheio: [string, string, any?][] = [
    ["GET", `/api/complaints/${rc.id}`], ["PATCH", `/api/complaints/${rc.id}`, { notes: "x" }], ["POST", `/api/complaints/${rc.id}/extract`, {}], ["POST", `/api/complaints/${rc.id}/draft`, {}], ["POST", `/api/complaints/${rc.id}/send`, { text: "Bom dia" }],
    ["PATCH", `/api/reviews/${av.id}`, { sentiment: "negative" }], ["POST", "/api/generate-response", { originalMessage: "x", platform: "google", reviewId: av.id }],
    ["POST", `/api/responses/${rs.id}/accept`, { responseText: "x" }], ["POST", `/api/responses/${rs.id}/discard`, {}], ["POST", `/api/responses/${rs.id}/regenerate`, {}], ["POST", `/api/inbox/${av.id}/publish`, { responseId: rs.id }],
    ["GET", `/api/social/carousel/${cr.id}`], ["POST", `/api/social/carousel/${cr.id}/slides/0/image`, {}], ["DELETE", `/api/extension/keys/${ch.id}`],
    ["GET", "/api/ai-visibility?establishmentId=10"], ["PUT", "/api/ai-visibility", { establishmentId: 10, city: "Lisboa", questions: ["Onde comer?"] }], ["PUT", "/api/review-requests", { establishmentId: 10, enabled: true }],
    ["GET", "/api/inbox?establishmentId=10"], ["GET", "/api/platforms/status?establishmentId=10"], ["POST", "/api/platforms/disconnect/google", { establishmentId: 10 }],
    ["PATCH", "/api/agency/clients/50", { name: "Outro" }], ["DELETE", "/api/agency/clients/50"],
  ];
  const estado = async () => JSON.stringify([
    await app.sql("SELECT * FROM establishments WHERE id IN (10, 50) ORDER BY id"), await app.sql("SELECT * FROM reviews"), await app.sql("SELECT * FROM responses"),
    await app.sql("SELECT * FROM complaints"), await app.sql("SELECT * FROM social_generations"), await app.sql("SELECT * FROM extension_keys"), await app.sql("SELECT * FROM ai_visibility_settings"),
    await app.sql("SELECT * FROM social_platform_connections"),
  ]);
  const antes = await estado();
  for (const conta of [2, 6]) for (const [m, u, b] of alheio) {
    const r = await pedir(conta, m, u, b);
    assert.doesNotMatch(JSON.stringify(r.corpo) ?? "", /SEGREDO/, `conta ${conta} leu ${m} ${u}`);
    assert.ok(r.status !== 429 && r.status < 500, `conta ${conta} ${m} ${u}: ${r.status}`);
  }
  assert.equal(await estado(), antes, "nada mudou nas contas alheias");
  // Controlo: o dono vê o que é dele, por isso as recusas acima são pelo dono e não por um endereço errado.
  assert.match(JSON.stringify((await pedir(1, "GET", `/api/complaints/${rc.id}`)).corpo), /SEGREDO/);
  assert.equal((await pedir(1, "GET", `/api/social/carousel/${cr.id}`)).status, 200);
  assert.match(JSON.stringify((await pedir(1, "GET", "/api/inbox?establishmentId=10")).corpo), /SEGREDO/);
  assert.match(JSON.stringify((await pedir(1, "GET", "/api/platforms/status?establishmentId=10")).corpo), /"google":{"connected":true/);
  assert.equal((await pedir(1, "DELETE", `/api/extension/keys/${ch.id}`)).status, 200);
});

test("dizer que se pagou não muda o plano, e o preço nunca vem do pedido", async () => {
  const aviso = { id: "evt_1", type: "checkout.session.completed", data: { object: { client_reference_id: "3", subscription: "sub_x", payment_status: "paid", metadata: { userId: "3", planId: "agency" } } } };
  assert.equal((await pedir(null, "POST", "/api/billing/webhook", aviso)).status, 400);
  assert.equal((await pedir(null, "POST", "/api/billing/webhook", aviso, { "stripe-signature": "t=1,v1=abc" })).status, 400);
  assert.equal((await pedir(3, "GET", "/api/billing/me?checkout=success&session_id=cs_falso&plan=agency")).corpo.planId, "trial");
  await pedir(3, "POST", "/api/billing/create-checkout-session", { planId: "starter", priceId: "price_meu", price: 1, amount: 1, unit_amount: 1, quantity: 0, trial_period_days: 365, discounts: [{ coupon: "TUDO" }] });
  const { args: [sessao] } = app.stripe.chamadas.filter((c) => c.nome === "checkout.sessions.create").at(-1)!;
  assert.deepEqual(sessao.line_items, [{ price: "price_x", quantity: 1 }]);
  assert.doesNotMatch(JSON.stringify(sessao), /price_meu|TUDO|trial_period/);
});
