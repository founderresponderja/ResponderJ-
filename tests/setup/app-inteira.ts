/**
 * A app inteira a correr nos testes: api/index.ts verdadeiro, com todas as rotas e regras de acesso, e PostgreSQL
 * (PGlite, em memória) com todas as migrações. Só se troca o que sai do servidor: a sessão (Clerk), os pagamentos
 * (Stripe), a IA e a rede (emails, Google). Um ficheiro de testes = uma app; dados sempre inventados.
 */
import { register } from "node:module";
import http from "node:http";
import { readFileSync, readdirSync } from "node:fs";
import type { AddressInfo } from "node:net";

const fake = (f: string) => new URL(`./fakes/${f}`, import.meta.url).href;
register("data:text/javascript," + encodeURIComponent(`
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
const { transformSync } = createRequire(${JSON.stringify(import.meta.url)})("esbuild");
const pacotes = ${JSON.stringify({ stripe: fake("stripe-app.ts"), "@clerk/backend": fake("clerk.ts"), "@google/genai": fake("genai-app.ts") })};
const doServidor = (u) => /\\/(server|api|shared)\\/[^?]*\\.ts$/.test(u) && !u.includes("node_modules");
export async function resolve(specifier, context, next) {
  if (pacotes[specifier] && doServidor(String(context.parentURL))) return next(pacotes[specifier], context);
  const r = await next(specifier, context);
  return r.url.endsWith("/server/db.ts") ? next(${JSON.stringify(fake("db-app.ts"))}, context) : r;
}
// O servidor é compilado com o esbuild, como na Vercel (o Node sozinho não tira as importações só de tipos).
export async function load(url, context, next) {
  if (!url.startsWith("file:") || !doServidor(url)) return next(url, context);
  const ficheiro = fileURLToPath(url);
  const { code } = transformSync(readFileSync(ficheiro, "utf8"), { loader: "ts", format: "esm", target: "node22", sourcefile: ficheiro });
  return { format: "module", source: code, shortCircuit: true };
}
`), import.meta.url);

export interface Resposta { status: number; corpo: any; cabecalhos: Headers }
type Tratador = (url: string, init: RequestInit) => Response | null | undefined | Promise<Response | null | undefined>;

export async function arrancarApp(ambiente: Record<string, string> = {}) {
  Object.assign(process.env, {
    NODE_ENV: "production", DATABASE_URL: "postgres://teste", CLERK_SECRET_KEY: "sk_test_falsa", ENCRYPTION_KEY: "chave-so-de-teste",
    CRON_SECRET: "agendamento-de-teste", RESEND_API_KEY: "re_teste", EMAIL_FROM: "Responder Já <nao-responder@responderja.pt>",
    RESEND_INBOUND_WEBHOOK_SECRET: `whsec_${Buffer.from("segredo-de-teste").toString("base64")}`,
    APP_BASE_URL: "https://www.responderja.pt", STRIPE_SECRET_KEY: "sk_test_falsa", STRIPE_WEBHOOK_SECRET: "whsec_teste",
    GOOGLE_CLIENT_ID: "cliente-de-teste", GOOGLE_CLIENT_SECRET: "segredo-de-teste", AGENT_PLATFORM_API_KEY: "chave-de-teste",
    ...ambiente,
  });

  // Rede: nada sai. Os emails ficam em `emails`; o resto tem de ter um tratador no teste.
  const emails: any[] = [];
  const saidas: { metodo: string; url: string }[] = [];
  const tratadores: Tratador[] = [];
  const verdadeiro = globalThis.fetch;
  globalThis.fetch = (async (alvo: any, init: RequestInit = {}) => {
    const url = String(alvo?.url || alvo);
    if (url.startsWith("http://127.0.0.1")) return verdadeiro(alvo, init);
    saidas.push({ metodo: init.method || "GET", url });
    for (const t of tratadores) { const r = await t(url, init); if (r) return r; }
    if (url === "https://api.resend.com/emails") { emails.push(JSON.parse(String(init.body))); return Response.json({ id: `em_${emails.length}` }); }
    throw new Error(`rede desligada nos testes: ${url}`);
  }) as typeof fetch;

  // Os relógios de limpeza do servidor não podem impedir o teste de acabar.
  const relogio = globalThis.setInterval;
  globalThis.setInterval = ((...a: Parameters<typeof relogio>) => { const t = relogio(...a); (t as any).unref?.(); return t; }) as typeof relogio;

  // Os registos da app só aparecem com VERBOSO=1.
  if (!process.env.VERBOSO) for (const k of ["log", "warn", "error"] as const) console[k] = () => {};

  const { pg } = await import("./fakes/db-app.ts");
  for (const pasta of ["drizzle", "migrations"]) {
    const dir = new URL(`../../${pasta}/`, import.meta.url);
    for (const f of readdirSync(dir).filter((x) => x.endsWith(".sql")).sort()) {
      await pg.exec(readFileSync(new URL(f, dir), "utf8").replaceAll("--> statement-breakpoint", ""));
    }
  }
  // A primeira versão da base (drizzle/0000) obriga a campos que o schema de hoje deixa vazios: segue-se o schema.
  const [schema, { getTableConfig, PgTable }, { is }] = await Promise.all([import("../../shared/schema.ts"), import("drizzle-orm/pg-core"), import("drizzle-orm")]);
  for (const tabela of Object.values(schema).filter((x) => is(x, PgTable)) as any[]) {
    const c = getTableConfig(tabela);
    for (const col of c.columns) if (!col.notNull && !col.primary) await pg.exec(`ALTER TABLE IF EXISTS "${c.name}" ALTER COLUMN "${col.name}" DROP NOT NULL`).catch(() => undefined);
  }
  // As migrações criam a conta do operador; cada teste cria as suas.
  await pg.exec("TRUNCATE users, establishments, agencies RESTART IDENTITY CASCADE");

  const [{ default: tratar }, { clerkFalso }, { stripeApp }, { iaApp }] = await Promise.all([
    import("../../api/index.ts"), import("./fakes/clerk.ts"), import("./fakes/stripe-app.ts"), import("./fakes/genai-app.ts"),
  ]);
  // Como a Vercel: `query` e `cookies` são propriedades do pedido que se podem reescrever (no Express 5 só se leem).
  const propriedade = (req: any, nome: string, valor: () => unknown) => {
    let v: unknown;
    Object.defineProperty(req, nome, { configurable: true, enumerable: true, get: () => (v ??= valor()), set: (x) => { v = x; } });
  };
  const servidor = http.createServer((req: any, res: any) => {
    propriedade(req, "query", () => Object.fromEntries(new URL(req.url, "http://x").searchParams));
    propriedade(req, "cookies", () => ({}));
    req.headers["x-forwarded-for"] ||= "203.0.113.9";
    res.status = (c: number) => { res.statusCode = c; return res; };
    res.json = (b: unknown) => { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(b)); return res; };
    tratar(req, res);
  });
  await new Promise<void>((r) => servidor.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;

  /** Pedido em nome de uma conta (null = sem sessão). `corpo` em texto segue tal como está. */
  const pedir = async (conta: number | null, metodo: string, caminho: string, corpo?: unknown, cabecalhos: Record<string, string> = {}): Promise<Resposta> => {
    const r = await verdadeiro(base + caminho, {
      method: metodo, redirect: "manual",
      headers: { ...(corpo !== undefined ? { "Content-Type": "application/json" } : {}), ...(conta ? { Authorization: `Bearer sessao:ck${conta}` } : {}), ...cabecalhos },
      body: corpo === undefined ? undefined : typeof corpo === "string" ? corpo : JSON.stringify(corpo),
    });
    const texto = await r.text();
    let json: any = texto;
    try { json = JSON.parse(texto); } catch { /* texto simples */ }
    return { status: r.status, corpo: json, cabecalhos: r.headers };
  };
  const sql = async (texto: string, valores: unknown[] = []): Promise<any[]> => (await pg.query<any>(texto, valores)).rows;
  /** Cria uma conta com sessão (o número é o id). */
  const conta = async (id: number, plano: "trial" | "starter" | "pro" | "agency", campos: Record<string, unknown> = {}) => {
    const c: Record<string, unknown> = {
      id, email: `conta${id}@exemplo.pt`, password: "x", first_name: `Nome${id}`, last_name: "", clerk_user_id: `ck${id}`,
      credits: 100, selected_plan: plano, subscription_plan: plano, last_login_at: new Date(), ...campos,
    };
    const k = Object.keys(c);
    await sql(`INSERT INTO users (${k.join(",")}) VALUES (${k.map((_, i) => `$${i + 1}`).join(",")})`, Object.values(c));
  };
  /** Agência com dono e membros ativos. */
  const agencia = async (id: number, dono: number, membros: number[]) => {
    await sql("INSERT INTO agencies (id, name, owner_id) VALUES ($1, $2, $3)", [id, `Agência ${id}`, dono]);
    for (const u of [dono, ...membros]) {
      await sql("UPDATE users SET agency_id = $1 WHERE id = $2", [id, u]);
      await sql("INSERT INTO agency_members (agency_id, user_id, role, status) VALUES ($1, $2, $3, 'active')", [id, u, u === dono ? "admin" : "member"]);
    }
  };
  const fechar = async () => { servidor.closeAllConnections(); await new Promise((r) => servidor.close(r)); await pg.close(); globalThis.fetch = verdadeiro; };
  return { pedir, sql, conta, agencia, emails, saidas, tratadores, fechar, clerk: clerkFalso, stripe: stripeApp, ia: iaApp, base };
}
