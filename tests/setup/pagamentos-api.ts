/**
 * Pagamentos a correr de verdade nos testes: rotas, serviços, assinatura dos avisos do Stripe e PostgreSQL (PGlite)
 * são os reais. Troca-se só o que sai do servidor: a sessão (Clerk), a API do Stripe e o envio de email (Resend).
 */
import { register } from "node:module";
import type { AddressInfo } from "node:net";

const fake = (f: string) => new URL(`./fakes/${f}`, import.meta.url).href;
const SWAPS: [string, string][] = [["/server/db.ts", fake("db.ts")], ["/server/auth.ts", fake("auth.ts")], ["/server/storage.ts", fake("storage-contas.ts")]];
register("data:text/javascript," + encodeURIComponent(`
const swaps = ${JSON.stringify(SWAPS)};
export async function resolve(specifier, context, next) {
  if (specifier === "stripe" && context.parentURL !== ${JSON.stringify(fake("stripe.ts"))}) return next(${JSON.stringify(fake("stripe.ts"))}, context);
  const r = await next(specifier, context);
  const swap = swaps.find(([end]) => r.url.endsWith(end));
  return swap ? next(swap[1], context) : r;
}
`), import.meta.url);

const SEGREDO = "whsec_so_para_testes";

export async function arrancar() {
  Object.assign(process.env, { STRIPE_SECRET_KEY: "sk_test_so_para_testes", STRIPE_WEBHOOK_SECRET: SEGREDO, RESEND_API_KEY: "re_teste", EMAIL_FROM: "teste@exemplo.pt", APP_BASE_URL: "https://www.responderja.pt" });
  // O registo de pedidos do servidor mistura-se com as mensagens do Node aos testes, na mesma saída.
  if (!process.env.VERBOSO) for (const k of ["log", "warn", "error"] as const) console[k] = () => {};
  const emails: any[] = [];
  const verdadeiro = globalThis.fetch;
  globalThis.fetch = (async (alvo: any, init: any = {}) => {
    if (!String(alvo).startsWith("https://api.resend.com/")) return verdadeiro(alvo, init);
    emails.push(JSON.parse(init.body));
    return new Response(JSON.stringify({ id: "email_1" }), { status: 200, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;

  const [{ pg, criarTabela }, schema, { default: express }, { registerBillingRoutes }, { stripeFalso, default: Stripe }] = await Promise.all([
    import("./fakes/db.ts"), import("../../shared/schema.ts"), import("express"), import("../../server/routes/billing.ts"), import("./fakes/stripe.ts"),
  ]);
  for (const t of [schema.users, schema.stripeEvents]) await criarTabela(t);
  await pg.exec("ALTER TABLE stripe_events ALTER COLUMN status SET DEFAULT 'processing'; ALTER TABLE stripe_events ALTER COLUMN attempts SET DEFAULT 1; ALTER TABLE stripe_events ALTER COLUMN received_at SET DEFAULT now();");
  const app = express();
  app.use("/api/billing/webhook", express.raw({ type: "application/json" }));
  app.use(express.json());
  // Tal como em produção: o que estiver aqui no meio não pode mexer no corpo do aviso, ou a assinatura deixa de bater certo.
  app.use((await import("../../server/middleware/security.ts")).applySecurity);
  registerBillingRoutes(app);
  const server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  /** Aviso do Stripe, assinado como os verdadeiros. */
  let n = 0;
  const aviso = async (type: string, object: any, id = `evt_${++n}`, segredo = SEGREDO) => {
    const payload = JSON.stringify({ id, object: "event", type, data: { object } });
    const signature = (new (Stripe as any)("sk_test_x")).webhooks.generateTestHeaderString({ payload, secret: segredo });
    const res = await verdadeiro(`${base}/api/billing/webhook`, { method: "POST", headers: { "Content-Type": "application/json", "stripe-signature": signature }, body: payload });
    return { status: res.status, corpo: await res.json() };
  };
  const pedir = async (conta: number, caminho: string, corpo?: unknown) => {
    const res = await verdadeiro(base + caminho, { method: corpo ? "POST" : "GET", headers: { "Content-Type": "application/json", "x-conta": String(conta) }, body: corpo ? JSON.stringify(corpo) : undefined });
    return { status: res.status, corpo: await res.json() };
  };
  const conta = async (id: number) => (await pg.query<any>("SELECT * FROM users WHERE id = $1", [id])).rows[0];
  const eventos = async () => (await pg.query<any>("SELECT id, type, status, error FROM stripe_events ORDER BY id")).rows;
  const limpar = async () => {
    emails.length = 0; stripeFalso.subscricoes.clear(); stripeFalso.checkouts.length = 0;
    delete process.env.STRIPE_PROMO_CODES; delete process.env.STRIPE_TAX_CHECKOUT;
    await pg.exec(`DELETE FROM stripe_events; DELETE FROM users;
      INSERT INTO users (id, email, first_name, subscription_plan, selected_plan, credits) VALUES (1, 'ana@exemplo.pt', 'Ana', 'trial', 'trial', 15), (2, 'rui@exemplo.pt', 'Rui', 'trial', 'trial', 15);`);
  };
  const fechar = async () => { globalThis.fetch = verdadeiro; server.closeAllConnections(); await new Promise((r) => server.close(r)); await pg.close(); };
  return { aviso, pedir, conta, eventos, emails, limpar, fechar, stripe: stripeFalso };
}
