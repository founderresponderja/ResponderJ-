/**
 * Percurso do Google a correr de verdade nos testes: ligar, sincronizar, ver na Caixa de entrada, publicar e retirar.
 * Express, rotas, serviços e PostgreSQL (PGlite) são os reais; troca-se a sessão (Clerk), o Google e o Facebook.
 * O Google falso só aceita os caminhos da documentação (accounts/…/locations/…/reviews/…) e devolve 404 ao resto,
 * como o verdadeiro: um servidor falso que aceitava tudo escondeu durante meses que publicar nunca funcionava.
 */
import { register } from "node:module";
import type { AddressInfo } from "node:net";

const fake = (f: string) => new URL(`./fakes/${f}`, import.meta.url).href;
const SWAPS: [string, string][] = [["/server/db.ts", fake("db.ts")], ["/server/auth.ts", fake("auth.ts")], ["/server/storage.ts", fake("storage.ts")]];
register("data:text/javascript," + encodeURIComponent(`
const swaps = ${JSON.stringify(SWAPS)};
export async function resolve(specifier, context, next) {
  const r = await next(specifier, context);
  const swap = swaps.find(([end]) => r.url.endsWith(end));
  return swap ? next(swap[1], context) : r;
}
`), import.meta.url);

type Avaliacao = { reviewId: string; autor: string; estrelas: string; texto: string; criada?: string; resposta?: string; estadoResposta?: string };
const LOCAL = "accounts/111/locations/222";
const nomeDe = (local: string) => LOCAL.replace("222", local);

/** Google Business Profile em memória, com as regras que interessam da API verdadeira. */
export class GoogleFalso {
  avaliacoes = new Map<string, Avaliacao>();
  pedidos: string[] = [];
  avariado = 0; // código de erro a devolver em todos os pedidos (0 = a funcionar)
  locais = ["222"];
  /** Nome e morada de um local, quando interessam ao teste. */
  fichas = new Map<string, { title?: string; storefrontAddress?: object }>();
  locaisAvariados = new Set<string>(); // as avaliações destes locais dão erro
  contas = ["111"]; // só a 111 tem locais; as outras recusam a lista

  por(...lista: Avaliacao[]) { this.porEm("222", ...lista); }
  /** Avaliações de outro local da mesma conta Google. */
  porEm(local: string, ...lista: Avaliacao[]) {
    if (!this.locais.includes(local)) this.locais.push(local);
    for (const a of lista) this.avaliacoes.set(`${nomeDe(local)}/reviews/${a.reviewId}`, { ...a });
  }
  de(reviewId: string) { return this.avaliacoes.get(`${LOCAL}/reviews/${reviewId}`); }
  repor() { this.avaliacoes.clear(); this.pedidos = []; this.avariado = 0; this.locais = ["222"]; this.fichas.clear(); this.locaisAvariados.clear(); this.contas = ["111"]; }

  private ver(nome: string, a: Avaliacao) {
    return {
      name: nome, reviewId: a.reviewId, reviewer: { displayName: a.autor }, starRating: a.estrelas, comment: a.texto,
      createTime: a.criada ?? "2026-12-01T12:00:00Z", updateTime: "2026-12-01T12:00:00Z",
      ...(a.resposta ? { reviewReply: { comment: a.resposta, updateTime: "2026-12-02T12:00:00Z", reviewReplyState: a.estadoResposta || "APPROVED" } } : {}),
    };
  }

  responder(url: URL, metodo: string, corpo: any): Response {
    this.pedidos.push(`${metodo} ${url.pathname}`);
    const json = (dados: unknown, status = 200) => new Response(JSON.stringify(dados), { status, headers: { "Content-Type": "application/json" } });
    const naoExiste = () => json({ error: { code: 404, message: "Requested entity was not found.", status: "NOT_FOUND" } }, 404);
    if (this.avariado) return json({ error: { code: this.avariado } }, this.avariado);
    if (url.hostname === "oauth2.googleapis.com") return json({ access_token: "novo", refresh_token: "novo", expires_in: 3600 });
    if (url.hostname === "mybusinessaccountmanagement.googleapis.com" && url.pathname === "/v1/accounts") return json({ accounts: this.contas.map((c) => ({ name: `accounts/${c}` })) });
    if (url.hostname === "mybusinessbusinessinformation.googleapis.com" && url.pathname.endsWith("/locations")) {
      if (url.pathname !== "/v1/accounts/111/locations") return json({ error: { code: 403 } }, 403);
      return json({ locations: this.locais.map((l) => ({ name: `locations/${l}`, title: "O Pátio", ...this.fichas.get(l) })) });
    }
    if (url.hostname !== "mybusiness.googleapis.com") return naoExiste();
    const lista = this.locais.map(nomeDe).find((nome) => url.pathname === `/v4/${nome}/reviews`);
    if (lista && this.locaisAvariados.has(lista.split("/").pop()!)) return json({ error: { code: 500 } }, 500);
    if (metodo === "GET" && lista) {
      const inicio = Number(url.searchParams.get("pageToken") || 0);
      const todas = [...this.avaliacoes].filter(([nome]) => nome.startsWith(`${lista}/`)).map(([nome, a]) => this.ver(nome, a));
      return json({ reviews: todas.slice(inicio, inicio + 50), ...(inicio + 50 < todas.length ? { nextPageToken: String(inicio + 50) } : {}) });
    }
    const m = /^\/v4\/(accounts\/[^/]+\/locations\/[^/]+\/reviews\/[^/]+)(\/reply)?$/.exec(url.pathname);
    const a = m && this.avaliacoes.get(m[1]);
    if (!m || !a) return naoExiste();
    if (metodo === "GET" && !m[2]) return json(this.ver(m[1], a));
    if (metodo === "PUT" && m[2]) { a.resposta = corpo.comment; a.estadoResposta = "APPROVED"; return json({ comment: a.resposta }); } // substitui a que lá estiver
    if (metodo === "DELETE" && m[2] && a.resposta) { delete a.resposta; return json({}); }
    return naoExiste();
  }
}

export async function arrancar() {
  Object.assign(process.env, { ENCRYPTION_KEY: "chave-so-para-testes", GOOGLE_CLIENT_ID: "teste", GOOGLE_CLIENT_SECRET: "teste" });
  const google = new GoogleFalso();
  /** Comentários criados no Facebook pela app (cada POST cria um, como no verdadeiro). */
  const facebook = { comentarios: [] as string[], avariado: false, apagado: "" };
  const verdadeiro = globalThis.fetch;
  globalThis.fetch = (async (alvo: any, init: any = {}) => {
    const url = new URL(typeof alvo === "string" ? alvo : alvo.url ?? String(alvo));
    if (url.hostname === "graph.facebook.com") {
      await new Promise((r) => setTimeout(r, 30)); // demora de rede: dá tempo a um segundo pedido
      if (facebook.avariado) return Response.json({ error: { message: "em baixo", code: 2 } }, { status: 500 });
      if (init.method === "POST") facebook.comentarios.push(init.body.get("message"));
      if (init.method === "DELETE") facebook.apagado = url.pathname.split("/").pop()!;
      return Response.json({ id: `comentario-${facebook.comentarios.length}`, success: true });
    }
    if (url.hostname === "oauth2.googleapis.com") return google.responder(url, "POST", null);
    return url.hostname.endsWith("googleapis.com") ? google.responder(url, init.method || "GET", init.body ? JSON.parse(init.body) : null) : verdadeiro(alvo, init);
  }) as typeof fetch;

  const [{ pg, criarTabela }, schema, { default: express }, { default: inbox }, { default: platforms }, { encryptSensitiveData }, { default: pendentes }, { registerAnalyticsRoutes }] = await Promise.all([
    import("./fakes/db.ts"), import("../../shared/schema.ts"), import("express"), import("../../server/routes/inbox.ts"),
    import("../../server/routes/platform-integrations.ts"), import("../../server/encryption.ts"), import("../../server/routes/reviews-ai.ts"), import("../../server/routes/analytics.ts"),
  ]);
  for (const t of [schema.users, schema.establishments, schema.reviews, schema.responses, schema.socialPlatformConnections]) await criarTabela(t);
  // Valores por omissão e a regra que trava repetidas, como na base de dados real.
  await pg.exec(`
    CREATE SEQUENCE reviews_seq START 1000; ALTER TABLE reviews ALTER COLUMN id SET DEFAULT nextval('reviews_seq');
    ALTER TABLE reviews ALTER COLUMN created_at SET DEFAULT now(); ALTER TABLE reviews ALTER COLUMN kind SET DEFAULT 'avaliacao';
    CREATE UNIQUE INDEX reviews_unicas ON reviews (establishment_id, platform, external_id);
    INSERT INTO users (id, email, subscription_plan) VALUES (1, 'ana@exemplo.pt', 'pro'), (2, 'rui@exemplo.pt', 'starter');
    CREATE SEQUENCE ligacoes_seq START 100; ALTER TABLE social_platform_connections ALTER COLUMN id SET DEFAULT nextval('ligacoes_seq');
    ALTER TABLE social_platform_connections ALTER COLUMN created_at SET DEFAULT now(); ALTER TABLE social_platform_connections ALTER COLUMN updated_at SET DEFAULT now();
    INSERT INTO establishments (id, user_id, name) VALUES (10, 1, 'O Pátio'), (11, 1, 'A Horta'), (20, 2, 'O Lagar');`);
  const token = await encryptSensitiveData("token-de-teste");
  const app = express();
  app.use(express.json());
  app.use("/api/inbox", inbox);
  app.use("/api/platforms", platforms);
  app.use("/api/reviews-ai", pendentes);
  registerAnalyticsRoutes(app);
  const server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  let consultas = 0;
  const query = pg.query.bind(pg);
  (pg as any).query = (...a: any[]) => { consultas++; return (query as any)(...a); };

  const pedir = async (metodo: string, caminho: string, corpo?: unknown, conta = 1) => {
    const res = await verdadeiro(base + caminho, { method: metodo, redirect: "manual", headers: { "Content-Type": "application/json", "x-conta": String(conta) }, body: corpo === undefined ? undefined : JSON.stringify(corpo) });
    return { status: res.status, corpo: await res.json().catch(() => null), destino: res.headers.get("location") };
  };
  const sql = async (texto: string, valores: unknown[] = []) => ((await (query as any)(texto, valores)) as { rows: any[] }).rows;
  /** Cada teste começa com o Google ligado ao negócio 10 e sem avaliações. */
  const limpar = async () => {
    google.repor();
    Object.assign(facebook, { comentarios: [], avariado: false, apagado: "" });
    await pg.exec("DELETE FROM responses; DELETE FROM reviews; DELETE FROM social_platform_connections;");
    await sql(`INSERT INTO social_platform_connections (id, user_external_id, user_id, establishment_id, platform, status, access_token, refresh_token, token_expires_at, meta, created_at, updated_at)
      VALUES (1, 'user_teste', 1, 10, 'google', 'connected', $1, $1, now() + interval '1 day', '{}', now(), now()), (2, 'user_teste', 1, 10, 'facebook', 'connected', $1, NULL, NULL, '{"pageId":"p1"}', now(), now())`, [token]);
  };
  const sincronizar = () => pedir("GET", "/api/platforms/sync/google?establishmentId=10");
  const avaliacao = async (reviewId: string) => (await sql("SELECT * FROM reviews WHERE external_id = $1", [reviewId]))[0];
  /** Resposta aceite (e paga) pela pessoa, pronta a publicar. */
  const aceitar = async (id: number, texto: string) => {
    await sql(`INSERT INTO responses (id, review_id, user_id, response_text, approval_status, approved_at, is_published, created_at)
      VALUES ($1, $1, 1, $2, 'approved', now(), false, now())`, [id, texto]);
    return id;
  };
  const publicar = (id: number) => pedir("POST", `/api/inbox/${id}/publish`, { responseId: id });
  const retirar = (id: number) => pedir("POST", `/api/inbox/${id}/unpublish`, { responseId: id });
  const contar = async (fn: () => Promise<unknown>) => { consultas = 0; await fn(); return consultas; };
  const fechar = async () => { globalThis.fetch = verdadeiro; server.closeAllConnections(); await new Promise((r) => server.close(r)); await pg.close(); };
  return { google, facebook, pedir, sql, limpar, sincronizar, avaliacao, aceitar, publicar, retirar, contar, fechar };
}
