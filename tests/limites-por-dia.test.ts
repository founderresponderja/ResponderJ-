// Tetos diários na base de dados (22/12/2026), com a app inteira a correr: pedidos à IA, emails que saem do nosso
// domínio, envio de ficheiros e emails recebidos. Dados inventados.
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { arrancarApp } from "./setup/app-inteira.ts";

const GRATIS = 1, ESSENCIAL = 2, OPERADOR = 9;
let app: Awaited<ReturnType<typeof arrancarApp>>;
before(async () => {
  app = await arrancarApp({ AI_DAILY_UNITS_MAX: "100", AI_DAILY_PUBLIC_MAX: "3" });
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
  await gastar("dia:ia:total", 78);
  assert.equal((await gerar(ESSENCIAL)).status, 200);
  assert.equal((await gerar(ESSENCIAL)).status, 200, "aos 80 % avisa, mas continua");
  assert.deepEqual(app.emails.map((e) => [e.to[0], e.subject]), [[`conta${OPERADOR}@exemplo.pt`, "[Responder Já] A IA já gastou 80 % do teto de hoje"]]);
  await app.sql("UPDATE daily_usage SET used = 100 WHERE key = 'dia:ia:total'");
  for (let i = 0; i < 2; i++) assert.equal((await gerar(ESSENCIAL)).status, 429);
  assert.equal(app.emails.length, 2, "mais um aviso, e só um: parou");
  assert.equal((await app.pedir(ESSENCIAL, "GET", "/api/inbox")).status, 200);
});

test("IA: dois pedidos ao mesmo tempo nunca passam os dois no último lugar", async () => {
  const { spendDaily } = await import("../server/services/daily-limits.ts");
  const r = await Promise.all(Array.from({ length: 12 }, () => spendDaily([{ key: "corrida", max: 5 }])));
  assert.equal(r.filter((x) => x.ok).length, 5);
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

test("emails de resposta a reclamações: 3 por reclamação e 5 por dia", async () => {
  await app.sql("INSERT INTO complaints (id, establishment_id, user_id, source, body) SELECT g, 20, $1, 'livro_papel', 'Texto' FROM generate_series(9001, 9003) g", [ESSENCIAL]);
  const enviar = (id: number, n: number) => app.pedir(ESSENCIAL, "POST", `/api/complaints/${id}/send`, { to: `pessoa${n}@exemplo.pt`, text: "Lamentamos o sucedido e já corrigimos o problema.", again: true });
  assert.deepEqual([(await enviar(9001, 1)).status, (await enviar(9001, 2)).status, (await enviar(9001, 3)).status, (await enviar(9001, 4)).status], [200, 200, 200, 429]);
  assert.deepEqual([(await enviar(9002, 5)).status, (await enviar(9002, 6)).status], [200, 200]);
  const r = await enviar(9003, 7);
  assert.equal(r.status, 429);
  assert.match(r.corpo.message, /copiar o texto/);
  assert.equal(app.emails.length, 5);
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
  const estados = [];
  for (let i = 0; i < 8; i++) estados.push((await enviar(ESSENCIAL)).status);
  assert.deepEqual(estados, [200, 200, 200, 200, 200, 200, 200, 429], "7 × 400 MB cabem em 3 GB; o oitavo não");
  await app.sql("DELETE FROM daily_usage");
  const fotos = [];
  for (let i = 0; i < 10; i++) fotos.push((await app.pedir(ESSENCIAL, "POST", "/api/social/media/upload-url", { name: `foto${i}.jpg`, type: "image/jpeg", size: 5_000_000 }, { Origin: "https://www.responderja.pt" })).status);
  assert.deepEqual(new Set(fotos), new Set([200]), "um post com 10 fotos passa inteiro");
});

/** Email recebido, com a assinatura do aviso do Resend. `dominio`: a assinatura do domínio de quem escreve bate certo? */
let n = 0;
async function chegaEmail(de: string, para: string, dominio: "pass" | "fail") {
  const id = `email-${++n}`;
  const corpo = JSON.stringify({ type: "email.received", data: { email_id: id, from: de, to: [para], subject: "Não consigo entrar" } });
  const instante = String(Math.floor(Date.now() / 1000));
  const assinatura = createHmac("sha256", Buffer.from("segredo-de-teste")).update(`${id}.${instante}.${corpo}`).digest("base64");
  app.tratadores.push((url) => url.endsWith(`/emails/receiving/${id}/attachments`) ? Response.json({ data: [] })
    : url.endsWith(`/emails/receiving/${id}`) ? Response.json({ from: de, text: "O ecrã fica em branco.", authentication: { dkim: dominio, dmarc: dominio } }) : null);
  return app.pedir(null, "POST", "/api/incidents/inbound-email", corpo, { "svix-id": id, "svix-timestamp": instante, "svix-signature": `v1,${assinatura}` });
}
const ultimo = async () => (await app.sql("SELECT user_id, reporter_email, ai_classified FROM incidents ORDER BY id DESC LIMIT 1"))[0];

test("reportes por email: só respondemos, e só gastamos IA, com clientes de remetente confirmado", async () => {
  const cliente = `conta${ESSENCIAL}@exemplo.pt`;
  assert.equal((await chegaEmail(cliente, "erros@suporte.responderja.pt", "pass")).status, 200);
  assert.deepEqual([(await ultimo()).user_id, app.emails.length, app.ia.pedidos.length], [ESSENCIAL, 1, 1]);
  for (const [de, dominio] of [["desconhecido@exemplo.com", "pass"], [cliente, "fail"]] as const) {
    assert.equal((await chegaEmail(de, "erros@suporte.responderja.pt", dominio)).status, 200);
    assert.deepEqual([(await ultimo()).user_id, (await ultimo()).reporter_email], [null, de], "fica registado, sem conta");
  }
  assert.deepEqual([app.emails.length, app.ia.pedidos.length], [1, 1], "sem email e sem IA para os outros");
});

test("emails recebidos: passado o teto do remetente, deixam de criar reportes", async () => {
  const quantos = async () => (await app.sql("SELECT count(*)::int AS n FROM incidents"))[0].n;
  const { limitKeyFor } = await import("../server/services/daily-limits.ts");
  await gastar(`dia:emails-de:reportes:${limitKeyFor("insistente@exemplo.com")}`, 30);
  const antes = await quantos();
  const r = await chegaEmail("insistente@exemplo.com", "erros@suporte.responderja.pt", "pass");
  assert.deepEqual([r.status, r.corpo.ignored, await quantos()], [200, true, antes]);
  assert.deepEqual(app.emails.map((e) => [e.to[0], e.subject]), [[`conta${OPERADOR}@exemplo.pt`, "[Responder Já] Emails recebidos a mais"]], "os operadores ficam a saber");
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
