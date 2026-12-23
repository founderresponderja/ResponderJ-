// Quem pode fazer o quê, com a app inteira a correr (api/index.ts e todas as migrações): membros de uma agência,
// pagamentos, ligações ao Google, chaves da extensão e telemóveis (22/12/2026). Dados inventados.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { arrancarApp } from "./setup/app-inteira.ts";

const DONO = 101, MEMBRO = 102, OUTRA = 201;
let app: Awaited<ReturnType<typeof arrancarApp>>;
before(async () => {
  app = await arrancarApp();
  await app.conta(DONO, "agency", { nif: "500000000", stripe_customer_id: "cus_dono", stripe_subscription_id: "sub_dono" });
  await app.conta(MEMBRO, "trial");
  await app.conta(OUTRA, "pro");
  await app.agencia(50, DONO, [MEMBRO]);
  await app.sql("INSERT INTO establishments (id, user_id, name) VALUES (900, $1, 'Cliente A'), (901, $2, 'O Pátio')", [DONO, OUTRA]);
  await app.sql("INSERT INTO complaints (establishment_id, user_id, source, body, consumer_name) VALUES (900, $1, 'livro_reclamacoes', 'Texto', 'Maria Inventada')", [DONO]);
});
after(() => app.fechar());
const quantas = async (tabela: string, id: number) => (await app.sql(`SELECT count(*)::int AS n FROM ${tabela} WHERE id = $1`, [id]))[0].n;
const estadoDoMembro = (estado: string) => app.sql("UPDATE agency_members SET status = $1 WHERE user_id = $2", [estado, MEMBRO]);

test("um membro da agência só exporta, vê ou apaga a sua própria conta", async () => {
  for (const base of ["/api/account", "/api/Account", "/API/ACCOUNT", "/api/account/"]) {
    const dados = await app.pedir(MEMBRO, "GET", `${base.replace(/\/$/, "")}/export`);
    if (dados.status === 200) assert.equal(dados.corpo.account.email, `conta${MEMBRO}@exemplo.pt`, base);
    const apagar = await app.pedir(MEMBRO, "POST", `${base.replace(/\/$/, "")}/delete`, { confirmEmail: `conta${DONO}@exemplo.pt` });
    assert.notEqual(apagar.status, 200, base);
  }
  assert.equal(await quantas("users", DONO), 1);
  assert.equal(await quantas("establishments", 900), 1);
  const eu = (await app.pedir(MEMBRO, "GET", "/api/auth/user")).corpo;
  assert.equal(eu.email, `conta${MEMBRO}@exemplo.pt`);
  assert.equal(eu.nif, null);
});

/** Um pedido com o caminho tal como se escreve (o fetch arruma as barras e tira o que vem depois do #). */
const pedidoCru = (conta: number, metodo: string, caminho: string) => new Promise<{ status: number; texto: string }>((resolve, reject) => {
  const { port } = new URL(app.base);
  const r = http.request({ host: "127.0.0.1", port, method: metodo, path: caminho, headers: { Authorization: `Bearer sessao:ck${conta}`, "Content-Type": "application/json" } }, (res) => {
    let texto = ""; res.on("data", (d) => { texto += d; }).on("end", () => resolve({ status: res.statusCode!, texto }));
  });
  r.on("error", reject).end(metodo === "POST" ? "{}" : undefined);
});

test("caminhos escritos de outra maneira não mostram a conta do dono a um membro", async () => {
  for (const caminho of ["/api/auth\\user", "/api/auth\\user#x", "/api\\account/export", "/api/account\\export#x", "/api\\billing/info", "/api/billing\\portal#x"]) {
    const { status, texto } = await pedidoCru(MEMBRO, caminho.includes("portal") ? "POST" : "GET", caminho);
    assert.doesNotMatch(texto, new RegExp(`conta${DONO}@|500000000|cus_dono`), `${caminho} -> ${status}`);
  }
});

test("as rotas que são só da própria pessoa ou do dono recusam um membro, mesmo que as outras regras falhem", async () => {
  // Última barreira: com o pedido já a correr como o dono, a rota tem de dizer que não.
  const { readFileSync } = await import("node:fs");
  const ler = (f: string) => readFileSync(new URL(`../server/${f}`, import.meta.url), "utf8");
  assert.match(ler("routes.ts"), /'\/api\/auth\/user', requireAuth, refuseMember/);
  const protegidas = (f: string) => [...ler(f).matchAll(/(?:app|router)\.\w+\(\s*"([^"]+)"[^\n]*requireAuth, refuseMember/g)].map((m) => m[1]).sort();
  assert.deepEqual(protegidas("routes/billing.ts"), ["/api/billing/create-checkout-session", "/api/billing/portal"]);
  assert.deepEqual(protegidas("routes/account.ts"), ["/delete", "/export", "/preferences", "/preferences"]);
  const { refuseMember } = await import("../server/middleware/member-rules.ts");
  let seguiu = 0; const res: any = { status(c: number) { this.codigo = c; return this; }, json() { return this; } };
  refuseMember({ member: { id: 1 } }, res, () => { seguiu++; });
  refuseMember({}, {}, () => { seguiu++; });
  assert.deepEqual([res.codigo, seguiu], [403, 1]);
});

test("os pagamentos são só do dono: portal, compra e faturas", async () => {
  for (const [metodo, caminho] of [["POST", "/api/billing/portal"], ["POST", "/api/Billing/portal"], ["POST", "/api/BILLING/create-checkout-session"]]) {
    assert.notEqual((await app.pedir(MEMBRO, metodo, caminho, { planId: "pro" })).status, 200, caminho);
  }
  assert.deepEqual((await app.pedir(MEMBRO, "GET", "/api/billing/info")).corpo.invoices, []);
  assert.equal((await app.pedir(DONO, "GET", "/api/billing/info")).corpo.invoices.length, 1, "o dono continua a ver as suas");
  assert.equal(app.stripe.chamadas.filter((c) => /portal|checkout/.test(c.nome)).length, 0);
});

test("se o dono da agência for operador, a equipa não herda esses poderes", async () => {
  await app.sql("UPDATE users SET is_admin = true WHERE id = $1", [DONO]);
  const { requireAuth } = await import("../server/auth.ts");
  const visto = await new Promise<any>((ok) => {
    const req: any = { headers: { authorization: `Bearer sessao:ck${MEMBRO}` }, originalUrl: "/api/inbox", method: "GET" };
    requireAuth(req, { status: () => ({ json: ok }) }, () => ok(req));
  });
  await app.sql("UPDATE users SET is_admin = false WHERE id = $1", [DONO]);
  assert.equal(Number(visto.user.id), DONO);
  assert.equal(Number(visto.member.id), MEMBRO);
  assert.deepEqual([visto.user.isAdmin, visto.user.isSuperAdmin], [false, false]);
});

test("não há plano pago sem pagamento confirmado pelo Stripe", async () => {
  for (const caminho of ["/api/billing/subscription", "/api/Billing/Subscription"]) {
    assert.equal((await app.pedir(OUTRA, "POST", caminho, { planId: "agency", paymentMethodId: "pm_x" })).status, 404, caminho);
  }
  assert.equal((await app.pedir(OUTRA, "GET", "/api/billing/subscription-status?email=conta101@exemplo.pt")).status, 404);
  assert.equal((await app.sql("SELECT subscription_plan FROM users WHERE id = $1", [OUTRA]))[0].subscription_plan, "pro");
});

test("/api/auth/user não devolve campos internos", async () => {
  const { corpo } = await app.pedir(DONO, "GET", "/api/auth/user");
  assert.equal(corpo.nif, "500000000", "o dono vê os seus dados");
  for (const campo of ["password", "clerkUserId", "passwordResetToken", "emailVerificationToken", "stripeCustomerId", "stripeSubscriptionId"]) assert.ok(!(campo in corpo), campo);
});

test("ligar o Google: só fica feito com a sessão da conta que começou", async () => {
  app.tratadores.push((url) => url === "https://oauth2.googleapis.com/token"
    ? Response.json({ access_token: "acesso-inventado", refresh_token: "renovacao-inventada", expires_in: 3600 })
    : url.startsWith("https://mybusinessaccountmanagement.googleapis.com/v1/accounts?") ? Response.json({ accounts: [{ name: "accounts/1" }] })
    : url.startsWith("https://mybusinessbusinessinformation.googleapis.com/v1/accounts/1/locations?") ? Response.json({ locations: [{ name: "locations/2", title: "O Lagar" }] }) : null);
  const comecar = async (conta: number, corpo: object = {}) => {
    const { oauthUrl } = (await app.pedir(conta, "POST", "/api/platforms/connect/google", corpo)).corpo;
    return new URL(oauthUrl).searchParams.get("state")!;
  };
  const voltar = async (state: string, extra = "") => {
    const r = await app.pedir(null, "GET", `/api/platforms/callback/google?state=${state}&code=codigo${extra}`);
    assert.equal(r.status, 302);
    return new URL(r.cabecalhos.get("location")!);
  };
  const ligacoes = () => app.sql("SELECT user_id, status, access_token, refresh_token FROM social_platform_connections WHERE platform = 'google' ORDER BY id");

  // Autorização começada numa conta e terminada noutra.
  const volta = await voltar(await comecar(OUTRA));
  const bilhete = volta.searchParams.get("ticket")!;
  assert.match(bilhete, /^[0-9a-f]{64}$/);
  assert.equal(volta.searchParams.get("status"), "finish");
  assert.deepEqual(await ligacoes(), [], "o regresso, sozinho, não liga nada");
  assert.equal((await app.pedir(null, "POST", "/api/platforms/finish", { ticket: bilhete })).status, 401);
  const recusa = await app.pedir(DONO, "POST", "/api/platforms/finish", { ticket: bilhete });
  assert.equal(recusa.status, 403);
  assert.equal(recusa.corpo.code, "other_account");
  assert.equal((await app.pedir(OUTRA, "POST", "/api/platforms/finish", { ticket: bilhete })).status, 400, "e o bilhete deixou de servir");
  assert.deepEqual(await ligacoes(), []);

  // Quem começou conhece o estado, mas não o bilhete: o estado não chega para concluir.
  const estado = await comecar(OUTRA);
  await voltar(estado);
  assert.equal((await app.pedir(OUTRA, "POST", "/api/platforms/finish", { ticket: estado })).status, 400);

  // O caminho normal.
  const certo = (await voltar(await comecar(OUTRA))).searchParams.get("ticket")!;
  const feito = await app.pedir(OUTRA, "POST", "/api/platforms/finish", { ticket: certo });
  assert.deepEqual([feito.status, feito.corpo.status, feito.corpo.establishmentId], [200, "connected", 901]);
  assert.equal((await ligacoes())[0].status, "connected");
  assert.equal((await app.pedir(OUTRA, "POST", "/api/platforms/finish", { ticket: certo })).status, 400, "serve uma só vez");

  // Fora do prazo.
  const tarde = (await voltar(await comecar(OUTRA))).searchParams.get("ticket")!;
  await app.sql("UPDATE oauth_states SET expires_at = now() - interval '1 minute' WHERE state LIKE 'bilhete:%'");
  assert.equal((await app.pedir(OUTRA, "POST", "/api/platforms/finish", { ticket: tarde })).status, 400);

  // Começada na app: o regresso abre a app.
  assert.match((await voltar(await comecar(OUTRA, { client: "app" }))).href, /^responderja:\/\/platforms\?platformConnect=google&status=finish&ticket=[0-9a-f]{64}$/);

  // Desligar apaga as chaves de acesso.
  assert.equal((await app.pedir(OUTRA, "POST", "/api/platforms/disconnect/google", {})).status, 200);
  assert.deepEqual((await ligacoes()).map((l) => [l.status, l.access_token, l.refresh_token]), [["disconnected", null, null]]);
});

test("ligar o Facebook: guarda a página, ou pede para escolher quando há várias", async () => {
  Object.assign(process.env, { FACEBOOK_APP_ID: "1", FACEBOOK_APP_SECRET: "segredo", FACEBOOK_REVIEWS_ENABLED: "true" });
  let paginas = [{ id: "p1", name: "O Pátio", access_token: "acesso-da-pagina" }];
  app.tratadores.push((url) => !url.startsWith("https://graph.facebook.com/") ? null
    : url.includes("/oauth/access_token") ? Response.json({ access_token: "acesso-da-pessoa", expires_in: 5_000_000 })
    : url.includes("/me/accounts") ? Response.json({ data: paginas }) : Response.json({ id: "77", name: "Pessoa Inventada" }));
  const ligar = async () => {
    const { oauthUrl } = (await app.pedir(OUTRA, "POST", "/api/platforms/connect/facebook", {})).corpo;
    const r = await app.pedir(null, "GET", `/api/platforms/callback/facebook?state=${new URL(oauthUrl).searchParams.get("state")}&code=codigo`);
    return (await app.pedir(OUTRA, "POST", "/api/platforms/finish", { ticket: new URL(r.cabecalhos.get("location")!).searchParams.get("ticket") })).corpo.status;
  };
  const guardada = async () => (await app.sql("SELECT status, access_token, meta FROM social_platform_connections WHERE platform = 'facebook' AND user_id = $1 ORDER BY id DESC LIMIT 1", [OUTRA]))[0];
  assert.equal(await ligar(), "connected");
  const uma = await guardada();
  assert.deepEqual([uma.status, uma.meta.pageName], ["connected", "O Pátio"]);
  assert.doesNotMatch(uma.access_token, /acesso-da-pagina/, "a chave fica cifrada");
  paginas = [...paginas, { id: "p2", name: "O Lagar", access_token: "outra" }];
  assert.equal(await ligar(), "choose_page");
  assert.equal((await guardada()).status, "pending_page");
});

test("créditos: ao mudar de plano a meio do mês, as respostas dadas à parte contam", async () => {
  const { BillingService } = await import("../server/services/billing-service.ts");
  await app.conta(301, "starter", { stripe_customer_id: "cus_301", stripe_subscription_id: "sub_301", current_period_start: "2026-12-01", current_period_end: "2027-01-01", credits: 70, credits_used_this_period: 180 });
  await app.sql("INSERT INTO credit_transactions (user_id, type, amount, created_at) VALUES (301, 'bonus', 200, '2026-12-05'), (301, 'usage', -180, '2026-12-10'), (301, 'bonus', 999, '2026-11-05')");
  const { PLANS } = await import("../shared/plans.ts");
  const mudar = (preco: string) => BillingService.syncSubscriptionToDatabase({
    id: "sub_301", customer: "cus_301", status: "active", metadata: { app: "responderja", planId: preco },
    current_period_start: Date.UTC(2026, 11, 1) / 1000, current_period_end: Date.UTC(2027, 0, 1) / 1000, items: { data: [{ price: { id: `price_${preco}` } }] },
  } as any);
  const creditos = async () => (await app.sql("SELECT subscription_plan AS plano, credits FROM users WHERE id = 301"))[0];
  await mudar("pro");
  assert.deepEqual(await creditos(), { plano: "pro", credits: PLANS.pro.monthlyResponses + 200 - 180 });
  await mudar("starter"); await mudar("pro");
  assert.deepEqual(await creditos(), { plano: "pro", credits: PLANS.pro.monthlyResponses + 200 - 180 }, "ir e voltar não dá nem tira respostas");
});

test("um membro só vê e só desliga as chaves da extensão que criou", async () => {
  const { id: doDono } = (await app.pedir(DONO, "POST", "/api/extension/keys", { label: "Do dono" })).corpo;
  const { id: doMembro } = (await app.pedir(MEMBRO, "POST", "/api/extension/keys", { label: "Do membro" })).corpo;
  const nomes = async (conta: number) => (await app.pedir(conta, "GET", "/api/extension/keys")).corpo.items.map((k: any) => k.label).sort();
  assert.deepEqual(await nomes(MEMBRO), ["Do membro"]);
  assert.deepEqual(await nomes(DONO), ["Do dono", "Do membro"]);
  assert.equal((await app.pedir(MEMBRO, "DELETE", `/api/extension/keys/${doDono}`)).status, 404);
  // O limite de 5 é por pessoa: as chaves de um não tiram lugar às do outro.
  const criar = async (conta: number) => app.pedir(conta, "POST", "/api/extension/keys", { label: "Mais" });
  const mais = [];
  for (const conta of [MEMBRO, DONO]) for (let i = 0; i < 4; i++) mais.push(await criar(conta));
  assert.deepEqual(mais.map((m) => m.status), Array(8).fill(200));
  for (const conta of [MEMBRO, DONO]) assert.equal((await criar(conta)).status, 400);
  for (const k of [doDono, doMembro, ...mais.map((m) => m.corpo.id)]) assert.equal((await app.pedir(DONO, "DELETE", `/api/extension/keys/${k}`)).status, 200);
});

test("a chave da extensão de um membro deixa de funcionar quando ele é suspenso", async () => {
  const { key } = (await app.pedir(MEMBRO, "POST", "/api/extension/keys", { label: "Chrome" })).corpo;
  const pelaExtensao = () => app.pedir(null, "GET", "/api/extension/me", undefined, { Authorization: `Bearer ${key}` });
  assert.equal((await pelaExtensao()).status, 200);
  await estadoDoMembro("suspended");
  const r = await pelaExtensao();
  await estadoDoMembro("active");
  assert.equal(r.status, 401);
  assert.equal((await pelaExtensao()).status, 200, "se voltar à equipa, a chave volta a servir");
  const doDono = (await app.pedir(DONO, "POST", "/api/extension/keys", {})).corpo.key;
  assert.equal((await app.pedir(null, "GET", "/api/extension/me", undefined, { Authorization: `Bearer ${doDono}` })).status, 200);
});

test("o telemóvel de um membro suspenso deixa de receber avisos das avaliações", async () => {
  const { tokensFor } = await import("../server/services/push-service.ts");
  for (const [conta, n] of [[DONO, 1], [MEMBRO, 2]]) {
    assert.equal((await app.pedir(conta, "POST", "/api/push/token", { token: `ExponentPushToken[telemovel-${n}]`, platform: "android", lang: "pt" })).status, 200);
  }
  const quem = async () => (await tokensFor([DONO])).map((t) => t.token).sort();
  assert.equal((await quem()).length, 2);
  await estadoDoMembro("suspended");
  const suspenso = await quem();
  await estadoDoMembro("active");
  assert.deepEqual(suspenso, ["ExponentPushToken[telemovel-1]"]);
});
