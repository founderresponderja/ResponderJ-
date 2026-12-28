// Tetos diários na base de dados (22/12/2026), com a app inteira a correr: pedidos à IA, emails que saem do nosso
// domínio, envio de ficheiros e emails recebidos. Dados inventados.
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { arrancarApp } from "./setup/app-inteira.ts";

const GRATIS = 1, ESSENCIAL = 2, OPERADOR = 9;
let app: Awaited<ReturnType<typeof arrancarApp>>;
before(async () => {
  app = await arrancarApp({ AI_DAILY_UNITS_MAX: "300", AI_DAILY_MEDIA_MAX: "3000", AI_DAILY_PUBLIC_MAX: "3" });
  await app.conta(GRATIS, "trial");
  await app.conta(ESSENCIAL, "starter");
  await app.conta(OPERADOR, "trial", { is_admin: true, is_super_admin: true });
  await app.sql("INSERT INTO establishments (id, user_id, name) VALUES (20, $1, 'O Lagar')", [ESSENCIAL]);
});
beforeEach(async () => { await app.sql("DELETE FROM daily_usage"); app.ia.pedidos.length = 0; app.emails.length = 0; });
after(() => app.fechar());
const gastar = (chave: string, n: number) => app.sql("INSERT INTO daily_usage (day, key, used) VALUES ((now() AT TIME ZONE 'Europe/Lisbon')::date, $1, $2)", [chave, n]);
const gerar = (conta: number, texto = "Comida ótima.", cabecalhos = {}) =>
  app.pedir(conta, "POST", "/api/generate-response", { platform: "google", originalMessage: texto }, cabecalhos);

test("IA: cada conta tem um teto por dia, com uma mensagem clara, e não gasta o das outras", async () => {
  await gastar(`dia:ia:conta:${ESSENCIAL}`, 99);
  assert.equal((await gerar(ESSENCIAL)).status, 200, "o centésimo pedido do dia ainda passa");
  const r = await gerar(ESSENCIAL);
  assert.equal(r.status, 429);
  assert.equal(r.corpo.code, "AI_DAILY_LIMIT");
  assert.match(r.corpo.message, /limite diário/);
  assert.equal(app.ia.pedidos.length, 1, "o pedido recusado não chega à IA");
  assert.equal((await gerar(GRATIS)).status, 200);
  const en = await app.pedir(ESSENCIAL, "POST", "/api/sofia/chat", { message: "Olá" }, { "X-RJ-Lang": "en" });
  assert.deepEqual([en.status, en.corpo.message], [429, "You have reached today's limit of AI requests. Please try again tomorrow."], "a Sofia conta para o mesmo teto");
});

test("IA: o teto de tudo junto pára, avisa os operadores uma só vez e deixa o resto do site a funcionar", async () => {
  await gastar("dia:ia:total:texto", 238);
  assert.equal((await gerar(ESSENCIAL)).status, 200);
  assert.equal((await gerar(ESSENCIAL)).status, 200, "aos 80 % avisa, mas continua");
  assert.deepEqual(app.emails.map((e) => [e.to[0], e.subject]), [[`conta${OPERADOR}@exemplo.pt`, "[Responder Já] A IA já gastou 80 % do teto de hoje"]]);
  await app.sql("UPDATE daily_usage SET used = 300 WHERE key = 'dia:ia:total:texto'");
  for (let i = 0; i < 2; i++) assert.equal((await gerar(ESSENCIAL)).status, 429);
  assert.equal(app.emails.length, 2, "mais um aviso, e só um: parou");
  assert.equal((await app.pedir(ESSENCIAL, "GET", "/api/inbox")).status, 200);
});

test("IA: um dia de muitas imagens e vídeos de uma conta não cala as respostas, nem as imagens e os vídeos dos outros", async () => {
  const { AiLimitError, aiAccountFor, runWithAiAccount, withAiBudget } = await import("../server/services/ai-budget.ts");
  const feitos: string[] = [];
  const ia = withAiBudget({ models: { generateContent: async (p: any) => feitos.push(p.model), generateVideos: async (p: any) => feitos.push(p.video ? "parte 2" : "parte 1") } });
  const agencia = (id: number) => aiAccountFor({ id, subscriptionPlan: "agency" });
  const video = (id: number) => runWithAiAccount(agencia(id), () => ia.models.generateVideos({ model: "veo" } as any));
  for (let i = 0; i < 3; i++) await video(50);
  await assert.rejects(video(50), (e: any) => e instanceof AiLimitError && /imagens e vídeos/.test(e.message), "o quarto vídeo do dia da mesma conta");
  await video(51);
  await runWithAiAccount(agencia(50), () => ia.models.generateContent({ model: "gemini" } as any));
  assert.equal((await gerar(ESSENCIAL)).status, 200, "as respostas às avaliações continuam");
  await app.sql("UPDATE daily_usage SET used = 3000 WHERE key = 'dia:ia:total:media'");
  await assert.rejects(video(52), /em pausa por hoje/);
  await runWithAiAccount(agencia(51), () => ia.models.generateVideos({ model: "veo", video: {} } as any));
  assert.deepEqual(feitos, ["parte 1", "parte 1", "parte 1", "parte 1", "gemini", "parte 2"], "a segunda parte de um vídeo já pago nunca é recusada");
});

test("IA: um pedido que a Google recusa por falta de capacidade não gasta o dia; outro erro gasta", async () => {
  const { aiAccountFor, runWithAiAccount, withAiBudget } = await import("../server/services/ai-budget.ts");
  let erro: any = Object.assign(new Error("RESOURCE_EXHAUSTED"), { status: 429 });
  const ia = withAiBudget({ models: { generateContent: async (_p: any) => { throw erro; }, generateVideos: async (_p: any) => { throw erro; } } });
  const pede = () => assert.rejects(runWithAiAccount(aiAccountFor({ id: 50, subscriptionPlan: "agency" }), () => ia.models.generateContent({ model: "imagem-image" } as any)));
  const gasto = async () => (await app.sql("SELECT coalesce(sum(used), 0)::int AS n FROM daily_usage"))[0].n;
  await pede(); await pede();
  await assert.rejects(runWithAiAccount(aiAccountFor({ id: 50, subscriptionPlan: "agency" }), () => ia.models.generateVideos({ model: "veo" } as any)));
  assert.equal(await gasto(), 0);
  erro = Object.assign(new Error("interno"), { status: 500 });
  await pede();
  assert.ok(await gasto() > 0);
});

test("IA: o agendamento da noite gasta no máximo metade do dia", async () => {
  const { withAiBudget } = await import("../server/services/ai-budget.ts");
  const ia = withAiBudget({ models: { generateContent: async () => ({}) } });
  await gastar("dia:ia:sem-conta:texto", 149);
  await ia.models.generateContent();
  await assert.rejects(ia.models.generateContent());
  assert.equal((await gerar(ESSENCIAL)).status, 200);
});

test("IA parada: um erro que não é dela continua a aparecer como erro", async () => {
  await app.sql("INSERT INTO daily_usage (day, key, used) VALUES ((now() AT TIME ZONE 'Europe/Lisbon')::date, 'dia:ia:total:texto', 300)");
  await app.sql("ALTER TABLE incidents ADD CONSTRAINT avaria CHECK (id < 0) NOT VALID");
  const r = await app.pedir(ESSENCIAL, "POST", "/api/incidents", { subject: "Botão", description: "O botão de publicar não responde." });
  await app.sql("ALTER TABLE incidents DROP CONSTRAINT avaria");
  assert.equal(r.status, 500, JSON.stringify(r.corpo));
  const sofia = await app.pedir(ESSENCIAL, "POST", "/api/sofia/chat", { message: "Olá" });
  assert.deepEqual([sofia.status, sofia.corpo.code], [429, "AI_DAILY_LIMIT"]);
});

test("tetos: o último lugar serve um só pedido, e um pedido recusado não gasta nada", async () => {
  // Com pedidos mesmo ao mesmo tempo foi provado num PostgreSQL 16 (1000 pedidos, teto de 300: passaram 300); aqui a base só tem uma ligação.
  const { spendDaily } = await import("../server/services/daily-limits.ts");
  const r = await Promise.all(Array.from({ length: 12 }, () => spendDaily([{ key: "corrida", max: 5 }])));
  assert.equal(r.filter((x) => x.ok).length, 5);
  assert.equal((await spendDaily([{ key: "livre", max: 5 }, { key: "corrida", max: 5 }])).ok, false);
  assert.equal((await app.sql("SELECT used FROM daily_usage WHERE key = 'dia:livre'"))[0].used, 0);
  assert.equal((await spendDaily([{ key: "grande", max: 5, amount: 6 }])).ok, false);
  assert.equal((await spendDaily([{ key: "mensal", max: 1, period: "mes" }])).ok, true);
  assert.equal((await spendDaily([{ key: "mensal", max: 1 }])).ok, true, "dia e mês contam à parte");
});

test("Sofia da página inicial: um teto por dia para todos os visitantes juntos", async () => {
  const visitante = (n: number) => app.pedir(null, "POST", "/api/ai/chat", { message: "Quanto custa?", language: "pt" }, { "X-Forwarded-For": `198.51.100.${n}` });
  for (let i = 1; i <= 3; i++) assert.equal((await visitante(i)).status, 200);
  const r = await visitante(4);
  assert.equal(r.status, 429);
  assert.match(r.corpo.error, /Sofia não está disponível/);
});

test("gerar uma resposta: texto com tamanho máximo, e o limite por minuto não depende do nome do navegador", async () => {
  await app.conta(3, "pro");
  assert.equal((await gerar(3, "a".repeat(5001))).status, 400);
  assert.equal(app.ia.pedidos.length, 0);
  const estados = [];
  for (let i = 0; i < 32; i++) estados.push((await gerar(3, "Boa comida.", { "User-Agent": `navegador ${i}`, "X-Forwarded-For": `203.0.113.${i}` })).status);
  assert.deepEqual([estados.slice(0, 28).every((s) => s === 200), estados.at(-1)], [true, 429], estados.join(" "));
});

test("o limite por minuto é de cada pessoa: numa equipa, uma não gasta o das outras", async () => {
  for (const c of [30, 31, 32]) await app.conta(c, c === 30 ? "agency" : "trial");
  await app.agencia(300, 30, [31, 32]);
  const quantas = async (c: number) => { let n = 0; for (let i = 0; i < 25; i++) n += Number((await gerar(c)).status === 200); return n; };
  assert.deepEqual([await quantas(31), await quantas(32)], [25, 25]);
});

test("emails de resposta a reclamações: 3 por reclamação e 5 por dia", async () => {
  await app.sql("INSERT INTO complaints (id, establishment_id, user_id, source, body) SELECT g, 20, $1, 'livro_papel', 'Texto' FROM generate_series(9001, 9003) g", [ESSENCIAL]);
  const enviar = (id: number, n: number) => app.pedir(ESSENCIAL, "POST", `/api/complaints/${id}/send`, { to: `pessoa${n}@exemplo.pt`, text: "Lamentamos o sucedido e já corrigimos o problema.", again: true });
  assert.deepEqual([(await enviar(9001, 1)).status, (await enviar(9001, 2)).status, (await enviar(9001, 3)).status, (await enviar(9001, 4)).status], [200, 200, 200, 429]);
  assert.deepEqual([(await enviar(9002, 5)).status, (await enviar(9002, 6)).status], [200, 200]);
  const r = await enviar(9003, 7);
  assert.equal(r.status, 429);
  assert.match(r.corpo.message, /por hoje.*copiar o texto/);
  assert.equal(app.emails.length, 5);
  await app.sql("DELETE FROM daily_usage");
  await gastar(`dia:x`, 1);
  await app.sql("INSERT INTO daily_usage (day, key, used) VALUES (date_trunc('month', now() AT TIME ZONE 'Europe/Lisbon')::date, $1, 50)", [`mes:respostas-reclamacoes:${ESSENCIAL}`]);
  assert.match((await enviar(9003, 8)).corpo.message, /deste mês/);
});

test("emails de resposta: um envio que falha não conta", async () => {
  await app.sql("INSERT INTO complaints (id, establishment_id, user_id, source, body) VALUES (9010, 20, $1, 'livro_papel', 'Texto')", [ESSENCIAL]);
  const enviar = () => app.pedir(ESSENCIAL, "POST", "/api/complaints/9010/send", { to: "pessoa@exemplo.pt", text: "Lamentamos o sucedido e já corrigimos o problema.", again: true });
  app.tratadores.unshift((url) => url === "https://api.resend.com/emails" ? new Response("{}", { status: 422 }) : null);
  for (let i = 0; i < 4; i++) assert.equal((await enviar()).status, 502);
  app.tratadores.shift();
  assert.equal((await enviar()).status, 200);
});

test("fotos e vídeos: só nos planos com redes sociais e com um teto de espaço por dia", async () => {
  const pedido = { name: "ferias.mp4", type: "video/mp4", size: 400 * 1024 * 1024, durationSec: 60 };
  process.env.SOCIAL_MEDIA_BUCKET = "bucket-de-teste";
  const { generateKeyPairSync } = await import("node:crypto");
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  process.env.GOOGLE_SERVICE_ACCOUNT_JSON = JSON.stringify({ client_email: "teste@exemplo.iam.gserviceaccount.com", private_key: privateKey.export({ type: "pkcs8", format: "pem" }) });
  app.tratadores.push((url) => url.startsWith("https://storage.googleapis.com/") ? new Response("{}", { headers: { location: "https://storage.googleapis.com/sessao" } })
    : url.startsWith("https://oauth2.googleapis.com/") ? Response.json({ access_token: "x", expires_in: 3600 }) : null);
  const enviar = (conta: number) => app.pedir(conta, "POST", "/api/social/media/upload-url", pedido, { Origin: "https://www.responderja.pt" });
  assert.equal((await enviar(GRATIS)).status, 402);
  const semOrigem = { name: "foto.jpg", type: "image/jpeg", size: 1000 };
  assert.equal((await app.pedir(ESSENCIAL, "POST", "/api/social/media/upload-url", semOrigem)).status, 200, "a app do telemóvel não envia Origin");
  assert.equal((await app.pedir(ESSENCIAL, "POST", "/api/social/media/upload-url", semOrigem, { Origin: "https://outro.exemplo" })).status, 403);
  await app.sql("DELETE FROM daily_usage");
  const estados = [];
  for (let i = 0; i < 8; i++) estados.push((await enviar(ESSENCIAL)).status);
  assert.deepEqual(estados, [200, 200, 200, 200, 200, 200, 200, 429], "7 × 400 MB cabem em 3 GB; o oitavo não");
  await app.sql("DELETE FROM daily_usage");
  const fotos = [];
  for (let i = 0; i < 10; i++) fotos.push((await app.pedir(ESSENCIAL, "POST", "/api/social/media/upload-url", { name: `foto${i}.jpg`, type: "image/jpeg", size: 5_000_000 }, { Origin: "https://www.responderja.pt" })).status);
  assert.deepEqual(new Set(fotos), new Set([200]), "um post com 10 fotos passa inteiro");
});

/** O último aviso, para o repetir como faz o Resend. */
let ultimoAviso: { corpo: string; cabecalhos: Record<string, string> };
/** Email recebido, com a assinatura do aviso do Resend. `dominio`: a assinatura do domínio de quem escreve bate certo? */
let n = 0;
async function chegaEmail(de: string, para: string, dominio: "pass" | "fail") {
  const id = `email-${++n}`;
  const corpo = JSON.stringify({ type: "email.received", data: { email_id: id, from: de, to: [para], subject: "Não consigo entrar" } });
  const instante = String(Math.floor(Date.now() / 1000));
  const assinatura = createHmac("sha256", Buffer.from("segredo-de-teste")).update(`${id}.${instante}.${corpo}`).digest("base64");
  app.tratadores.push((url) => url.endsWith(`/emails/receiving/${id}/attachments`) ? Response.json({ data: [] })
    : url.endsWith(`/emails/receiving/${id}`) ? Response.json({ from: de, text: "O ecrã fica em branco.", authentication: { dkim: dominio, dmarc: dominio } }) : null);
  ultimoAviso = { corpo, cabecalhos: { "X-Forwarded-For": `192.0.2.${n % 250}`, "svix-id": id, "svix-timestamp": instante, "svix-signature": `v1,${assinatura}` } };
  return app.pedir(null, "POST", "/api/incidents/inbound-email", corpo, ultimoAviso.cabecalhos);
}
const ultimo = async () => (await app.sql("SELECT user_id, reporter_email, ai_classified FROM incidents ORDER BY id DESC LIMIT 1"))[0];

test("reportes por email: só respondemos, e só gastamos IA, com clientes de remetente confirmado", async () => {
  const cliente = `conta${ESSENCIAL}@exemplo.pt`;
  // O aviso de bug novo à administração é outro email, sem limite de quem reporta (tests/saude-e-bugs.test.ts).
  const aQuemReporta = () => app.emails.filter((e) => e.to[0] !== `conta${OPERADOR}@exemplo.pt`).length;
  assert.equal((await chegaEmail(cliente, "erros@suporte.responderja.pt", "pass")).status, 200);
  assert.deepEqual([(await ultimo()).user_id, aQuemReporta(), app.ia.pedidos.length], [ESSENCIAL, 1, 1]);
  for (const [de, dominio] of [["desconhecido@exemplo.com", "pass"], [cliente, "fail"]] as const) {
    assert.equal((await chegaEmail(de, "erros@suporte.responderja.pt", dominio)).status, 200);
    assert.deepEqual([(await ultimo()).user_id, (await ultimo()).reporter_email], [null, de], "fica registado, sem conta");
  }
  assert.deepEqual([aQuemReporta(), app.ia.pedidos.length], [1, 1], "sem email e sem IA para os outros");
});

test("emails recebidos: passado o teto do remetente, deixam de criar reportes", async () => {
  const quantos = async () => (await app.sql("SELECT count(*)::int AS n FROM incidents"))[0].n;
  const { limitKeyFor } = await import("../server/services/daily-limits.ts");
  await gastar(`dia:emails-de:reportes:${limitKeyFor("insistente@exemplo.com")}`, 30);
  const antes = await quantos();
  const r = await chegaEmail("insistente@exemplo.com", "erros@suporte.responderja.pt", "pass");
  assert.deepEqual([r.status, r.corpo.ignored, await quantos()], [200, true, antes]);
  assert.deepEqual(app.emails.filter((e) => !/Bug novo/.test(e.subject)).map((e) => [e.to[0], e.subject]), [[`conta${OPERADOR}@exemplo.pt`, "[Responder Já] Emails a mais: os reportes de erro"]], "os operadores ficam a saber");
});

test("reclamações por email: o mesmo remetente pode escrever a muitos negócios (o Livro de Reclamações escreve a todos)", async () => {
  await app.sql("INSERT INTO establishments (id, user_id, name, complaints_token) SELECT g, $1, 'Negócio ' || g, 'codigonegocio' || g FROM generate_series(100, 134) g", [ESSENCIAL]);
  const antes = (await app.sql("SELECT count(*)::int AS n FROM complaints"))[0].n;
  for (let g = 100; g <= 134; g++) {
    const r = await chegaEmail("noreply@livroreclamacoes.pt", `reclamacoes-codigonegocio${g}@suporte.responderja.pt`, "pass");
    assert.equal(r.corpo.ignored, undefined, `negócio ${g}: ${JSON.stringify(r.corpo)}`);
  }
  assert.equal((await app.sql("SELECT count(*)::int AS n FROM complaints"))[0].n - antes, 35);
});

test("reclamações por email: passado o teto, o Resend volta a tentar e os operadores sabem de que negócio se trata", async () => {
  const quantas = async () => (await app.sql("SELECT count(*)::int AS n FROM complaints"))[0].n;
  await gastar("dia:emails-para:negocio:codigonegocio100", 99);
  const antes = await quantas();
  const [ultima, aMais] = [await chegaEmail("ana@exemplo.com", "reclamacoes-codigonegocio100@suporte.responderja.pt", "pass"), await chegaEmail("rui@exemplo.com", "reclamacoes-codigonegocio100@suporte.responderja.pt", "pass")];
  assert.deepEqual([ultima.status, aMais.status, await quantas() - antes], [200, 503, 1]);
  // O aviso de saúde sai em segundo plano por erros dos testes anteriores: pode chegar a meio deste.
  const avisos = app.emails.map((e) => e.subject).filter((s) => !/problemas? na app/.test(s));
  assert.deepEqual(avisos, ["[Responder Já] Emails a mais: as reclamações de «Negócio 100»"]);
  await app.sql("DELETE FROM daily_usage");
  const repetida = await app.pedir(null, "POST", "/api/incidents/inbound-email", ultimoAviso.corpo, ultimoAviso.cabecalhos);
  assert.deepEqual([repetida.status, await quantas() - antes], [200, 2], "a repetição entra quando há espaço");
});

test("a verificação de saúde é pública: não diz o projeto nem o modelo da IA", async () => {
  const { status, corpo } = await app.pedir(null, "GET", "/api/health");
  assert.equal(status, 200);
  assert.deepEqual([corpo.status, corpo.ai], ["ok", "ok"]);
  assert.doesNotMatch(JSON.stringify(corpo), /gemini|amplia|europe/i);
});

test("a limpeza diária apaga os contadores antigos", async () => {
  await app.sql("INSERT INTO daily_usage (day, key, used) VALUES (current_date - 60, 'dia:velho', 1), (current_date, 'dia:novo', 1)");
  const { runRetention } = await import("../server/services/retention.ts");
  await runRetention();
  assert.deepEqual((await app.sql("SELECT key FROM daily_usage ORDER BY key")).map((l) => l.key), ["dia:novo"]);
});
