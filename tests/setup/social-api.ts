/**
 * Rotas de /api/social a correr de verdade nos testes: Express e PostgreSQL (PGlite, em memória) reais, com as
 * migrações do módulo. Só se troca o que sai do servidor: a sessão (Clerk), a IA da Google e o limite por minuto.
 */
import { register } from "node:module";
import { readFileSync } from "node:fs";
import { generateKeyPairSync } from "node:crypto";
import type { AddressInfo } from "node:net";

const fake = (f: string) => new URL(`./fakes/${f}`, import.meta.url).href;
const SWAPS: [string, string][] = [
  ["/server/db.ts", fake("db.ts")],
  ["/server/auth.ts", fake("auth.ts")],
  ["/server/middleware/security.ts", fake("security.ts")],
  ["/server/services/genai-client.ts", fake("genai-client.ts")],
];
register("data:text/javascript," + encodeURIComponent(`
const swaps = ${JSON.stringify(SWAPS)};
export async function resolve(specifier, context, next) {
  if (specifier === "@google/genai" && String(context.parentURL).endsWith("/server/routes/social.ts")) return next(${JSON.stringify(fake("google-genai.ts"))}, context);
  const r = await next(specifier, context);
  const swap = swaps.find(([end]) => r.url.endsWith(end));
  return swap ? next(swap[1], context) : r;
}
`), import.meta.url);

export const BUCKET = "bucket-de-teste";

/** Liga o armazenamento e o vídeo com uma chave criada na hora (nunca uma chave verdadeira). */
export function ligarArmazenamento() {
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  process.env.SOCIAL_MEDIA_BUCKET = BUCKET;
  process.env.GOOGLE_SERVICE_ACCOUNT_JSON = JSON.stringify({ client_email: "teste@exemplo.iam.gserviceaccount.com", private_key: privateKey.export({ type: "pkcs8", format: "pem" }) });
}

export async function arrancar() {
  process.env.SOCIAL_IMAGE_SECRET = "segredo-de-teste";
  const [{ pg, criarTabela }, { ai }, schema, { default: express }, { default: social }] = await Promise.all([
    import("./fakes/db.ts"), import("./fakes/ai.ts"), import("../../shared/schema.ts"), import("express"), import("../../server/routes/social.ts"),
  ]);
  for (const t of [schema.users, schema.establishments, schema.reviews]) await criarTabela(t);
  for (const m of ["20261130_01_social_generations", "20261130_02_social_profiles", "20261130_03_social_images", "20261221_01_social_scheduled_posts", "20261222_03_limites_por_dia"]) {
    await pg.exec(readFileSync(new URL(`../../migrations/${m}.sql`, import.meta.url), "utf8"));
  }
  // Dados inventados. Conta 1 Profissional, 2 Essencial, 3 Gratuito, 4 Agência.
  await pg.exec(`
    INSERT INTO users (id, email, subscription_plan) VALUES (1, 'ana@exemplo.pt', 'pro'), (2, 'rui@exemplo.pt', 'starter'), (3, 'eva@exemplo.pt', 'trial'), (4, 'agencia@exemplo.pt', 'agency');
    INSERT INTO establishments (id, user_id, name, brand_tone) VALUES (10, 1, 'O Pátio', 'warm'), (20, 2, 'O Lagar', NULL), (40, 4, 'Cliente A', NULL), (41, 4, 'Cliente B', NULL);
    INSERT INTO reviews (id, establishment_id, platform, author_name, rating, review_text) VALUES
      (100, 10, 'google', 'Joana Lopes', 5, 'Comida ótima e atendimento rápido.'), (101, 10, 'google', 'Pedro Neves', 2, 'Esperei muito.'), (200, 20, 'google', 'Rita Sousa', 5, 'Voltarei com toda a certeza.');`);
  const app = express();
  app.use(express.json({ limit: "2mb" }));
  app.use("/api/social", social);
  const server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  /** Pedido em nome de uma conta (null = sem sessão). */
  const pedir = async (conta: number | null, metodo: string, caminho: string, corpo?: unknown, cabecalhos: Record<string, string> = {}) => {
    const res = await fetch(caminho.startsWith("/api/") ? base + caminho : `${base}/api/social${caminho}`, {
      method: metodo,
      headers: { "Content-Type": "application/json", ...(conta ? { "x-conta": String(conta) } : {}), ...cabecalhos },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
    const bytes = Buffer.from(await res.arrayBuffer());
    let json: any = null;
    try { json = JSON.parse(bytes.toString("utf8")); } catch { /* imagem ou vazio */ }
    return { status: res.status, corpo: json, bytes, tipo: res.headers.get("content-type") || "" };
  };
  const sql = async (texto: string, valores: unknown[] = []) => (await pg.query<any>(texto, valores)).rows;
  /** Cada teste começa sem gerações nem publicações, e com a IA a responder bem. */
  const limpar = async () => {
    await pg.exec("DELETE FROM social_scheduled_posts; DELETE FROM social_images; DELETE FROM social_generations; DELETE FROM social_profiles; DELETE FROM daily_usage;");
    ai.repor();
  };
  const fechar = async () => { server.closeAllConnections(); await new Promise((r) => server.close(r)); await pg.close(); };
  return { pedir, sql, limpar, fechar, ai };
}
