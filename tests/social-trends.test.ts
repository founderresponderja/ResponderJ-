// Ideias em tendência (maqueta e decisões do Luís a 08/12/2026): não gastam gerações, todos os planos,
// 3 pesquisas no plano gratuito; pesquisa Google com fontes e sugestões de pesquisa da Google.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { TRENDS_LIMITS, trendsQuota } from "../shared/social-trends.ts";
import { buildTrendsPrompt, groundingFrom, parseTrends, validateTrendsInput } from "../server/services/social-trends-logic.ts";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("limites: 3 no gratuito; pagos sem limite mensal (só travões por dia e por minuto)", () => {
  assert.equal(TRENDS_LIMITS.freePerMonth, 3);
  assert.deepEqual(trendsQuota({ isFree: true, usedMonth: 2, usedDay: 2, usedMinute: 0 }), { allowed: true, remaining: 0 });
  assert.deepEqual(trendsQuota({ isFree: true, usedMonth: 3, usedDay: 0, usedMinute: 0 }), { allowed: false, reason: "free_limit", remaining: 0 });
  assert.deepEqual(trendsQuota({ isFree: false, usedMonth: 500, usedDay: 3, usedMinute: 0 }), { allowed: true, remaining: -1 });
  assert.equal(trendsQuota({ isFree: false, usedMonth: 0, usedDay: TRENDS_LIMITS.paidPerDay, usedMinute: 0 }).allowed, false);
  assert.equal(trendsQuota({ isFree: false, usedMonth: 0, usedDay: 0, usedMinute: TRENDS_LIMITS.perMinute }).allowed, false);
  assert.equal(trendsQuota({ isFree: true, isAdmin: true, usedMonth: 99, usedDay: 99, usedMinute: 99 }).allowed, true);
});

test("validação e pedido: rede, setor, país, data de hoje, nada inventado", () => {
  assert.equal(validateTrendsInput({ network: "myspace" }).ok, false);
  assert.equal(validateTrendsInput({ country: "XX" }).ok, false);
  assert.equal(validateTrendsInput({ sector: "x".repeat(61) }).ok, false);
  const v = validateTrendsInput({ network: "tiktok", sector: " pastelaria ", country: "pt", language: "es" });
  assert.ok(v.ok && v.value.country === "PT" && v.value.sector === "pastelaria");
  if (!v.ok) return;
  const p = buildTrendsPrompt(v.value, new Date("2026-12-08T10:00:00Z"));
  assert.match(p, /Today is 2026-12-08/);
  assert.match(p, /TikTok/);
  assert.match(p, /Portugal/);
  assert.match(p, /sector: pastelaria/);
  assert.match(p, /never invent events, dates or numbers/);
  assert.match(p, /Write everything in Spanish/);
  assert.match(buildTrendsPrompt({ ...v.value, sector: "" , businessType: "alojamento local" }), /sector: alojamento local/);
});

test("resposta: 3 tendências, tipo válido, texto limpo", () => {
  const r = parseTrends("```json\n" + JSON.stringify({ trends: [
    { kind: "date", title: "Feriado", why: "Dia 8", postIdea: "Lanche de feriado" },
    { kind: "inventado", title: "Bolo-rei", why: "", postIdea: "Equipa fruta?" },
    { kind: "format", title: "", postIdea: "sem título" },
    { kind: "rising", title: "Quarta", postIdea: "Quarta ideia" },
    { kind: "rising", title: "Quinta", postIdea: "Quinta ideia" },
  ] }) + "\n```");
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.value.length, 3);
    assert.equal(r.value[1].kind, "week", "tipo desconhecido passa a «Esta semana»");
    assert.deepEqual(r.value.map((x) => x.title), ["Feriado", "Bolo-rei", "Quarta"]);
  }
  assert.equal(parseTrends(JSON.stringify({ trends: [] })).ok, false);
  assert.equal(parseTrends("nada").ok, false);
});

test("fontes e pesquisas vêm da Google (não do texto da IA): só https, sem repetidas, no máximo 6", () => {
  const g = groundingFrom({ candidates: [{ groundingMetadata: {
    groundingChunks: [{ web: { uri: "https://publico.pt/x", title: "publico.pt" } }, { web: { uri: "https://publico.pt/x", title: "dup" } }, { web: { uri: "javascript:alert(1)", title: "mau" } }, { web: { uri: "https://nit.pt/y" } }],
    webSearchQueries: ["feriado 8 dezembro", ""],
    searchEntryPoint: { renderedContent: "<div>chips</div>" },
  } }] });
  assert.deepEqual(g.sources, [{ title: "publico.pt", url: "https://publico.pt/x" }, { title: "nit.pt", url: "https://nit.pt/y" }]);
  assert.deepEqual(g.queries, ["feriado 8 dezembro"]);
  assert.equal(g.searchSuggestions, "<div>chips</div>");
  assert.deepEqual(groundingFrom({}), { sources: [], queries: [], searchSuggestions: "" });
});

test("contagem das pesquisas no Postgres (PGlite): mês, dia e minuto; não conta outros tipos", async () => {
  const src = read("server/routes/social.ts");
  const sql = src.slice(src.indexOf("`SELECT count(*) FILTER"), src.indexOf("FROM social_generations WHERE user_id = $1 AND kind = 'trends'`") + "FROM social_generations WHERE user_id = $1 AND kind = 'trends'`".length).slice(1, -1);
  const db = new PGlite();
  await db.exec(`CREATE TABLE social_generations (id serial primary key, user_id int, kind text, result jsonb, created_at timestamptz default now());
    INSERT INTO social_generations (user_id, kind, created_at) VALUES (1,'trends',now()), (1,'trends',now() - interval '2 hours'), (1,'trends',now() - interval '3 days'), (1,'drafts',now()), (2,'trends',now());
    INSERT INTO social_generations (user_id, kind, result, created_at) VALUES (1,'trends','{"failed":true}',now());`);
  const monthStart = new Date(Date.now() - 10 * 86400000);
  const row: any = (await db.query(sql, [1, monthStart])).rows[0];
  // A falhada não gasta as do plano gratuito (mês), mas conta nos travões (dia e minuto).
  assert.deepEqual({ month: row.month, day: row.day, minute: row.minute }, { month: 3, day: 3, minute: 2 });
});

test("servidor: tendências não contam como gerações; reserva antes da IA; Google obrigatório no ecrã", () => {
  const src = read("server/routes/social.ts");
  // Vídeo com IA (09/12/2026): o mês passou a ser pesado em SQL (MONTH_USAGE_SQL, tendências = 0,
  // testado em tests/social-video-sql.test.ts); o minuto continua a excluir as tendências.
  assert.equal((src.match(/ne\(socialGenerations\.kind, "trends"\)/g) || []).length, 1, "fora do minuto das gerações");
  // Fora do mês das gerações: provado a correr a rota em tests/social-api.test.ts.
  const route = src.slice(src.indexOf('router.post("/trends"'), src.indexOf("// ---- Carrossel do Instagram"));
  assert.ok(route.indexOf("await reserve(") > 0 && route.indexOf("await reserve(") < route.indexOf("requireGenAI()"), "reserva antes de chamar a IA");
  assert.doesNotMatch(route, /await guard\(req, res\)/, "não gasta gerações");
  assert.match(route, /tools: \[\{ googleSearch: \{\} \}\]/);
  assert.match(src, /trends: await trendsUsage\(req\.user\)/);
  const panel = read("components/SocialTrendsPanel.tsx");
  assert.match(panel, /srcDoc=\{`<base target="_blank">\$\{found\.searchSuggestions\}`\}/);
  assert.match(panel, /sandbox="allow-popups allow-popups-to-escape-sandbox"/, "sem scripts na moldura da Google");
  assert.match(panel, /rel="noopener noreferrer"/);
  assert.match(read("components/SocialPage.tsx"), /<SocialTrendsPanel /);
});

// Revisor de PR (#133): as pesquisas falhadas eram apagadas e não contavam para nenhum travão (chamadas
// pagas sem fim); o tom e a língua voltavam aos do perfil; avisos para leitores de ecrã.
test("falhas contam nos travões; o travão por dia vale para todos os planos", () => {
  assert.equal(trendsQuota({ isFree: true, usedMonth: 0, usedDay: TRENDS_LIMITS.paidPerDay, usedMinute: 0 }).allowed, false);
  const route = read("server/routes/social.ts").slice(read("server/routes/social.ts").indexOf('router.post("/trends"'));
  const afterAi = route.slice(route.indexOf("requireGenAI()"), route.indexOf("// ---- Carrossel do Instagram"));
  assert.doesNotMatch(afterAi, /await release\(\)/, "depois de chamar a IA a reserva já não sai");
  assert.equal((afterAi.match(/await markFailed\(\)/g) || []).length, 2);
});

test("tendências: só os contadores voltam a ser lidos; zona de avisos sempre presente", () => {
  const page = read("components/SocialPage.tsx");
  assert.match(page, /onUsed=\{refreshUsage\}/);
  assert.match(page, /const refreshUsage = useCallback\(async \(\) => \{\n\s+try \{ setUsage\(await api\('\/api\/social\/usage'\)\); \}/);
  const panel = read("components/SocialTrendsPanel.tsx");
  assert.match(panel, /<p className="sr-only" aria-live="polite">\n\s+\{busy \?/);
});

// Revisor de PR (#133, 2.ª volta): resultados antigos depois de uma falha; reserva pendente se a base de dados falhar.
test("tendências: nova pesquisa limpa os resultados antigos; falhas da base de dados ficam registadas", () => {
  const panel = read("components/SocialTrendsPanel.tsx");
  assert.ok(panel.indexOf("setFound(null);") < panel.indexOf("await api('/api/social/trends'"));
  const route = read("server/routes/social.ts").slice(read("server/routes/social.ts").indexOf('router.post("/trends"'));
  assert.doesNotMatch(route.slice(0, route.indexOf("// ---- Carrossel")), /\.catch\(\(\) => undefined\)/, "sem erros calados");
  // Contar e reservar é uma só transação: se a base de dados falhar, não fica reserva nenhuma.
  assert.match(route, /await reserve\(req\.user\.id, \{\n\s+kind: "trends"/);
});
