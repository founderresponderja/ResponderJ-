// Publicar no Google (22/12/2026). Com o código antigo, publicar falhava sempre: enviava-se o código curto da
// avaliação e a API só aceita o nome completo (accounts/…/locations/…/reviews/…).
import { test, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { arrancar } from "./setup/google-api.ts";

const t = await arrancar();
after(t.fechar);
beforeEach(() => t.limpar());

const joana = { reviewId: "AbFvOq-joana", autor: "Joana Lopes", estrelas: "FIVE", texto: "Comida ótima e atendimento rápido." };
const pedro = { reviewId: "AbFvOq-pedro", autor: "Pedro Neves", estrelas: "TWO", texto: "Esperei muito." };

test("sincronizar e publicar: a resposta chega à avaliação certa no Google", async () => {
  t.google.por(joana, pedro);
  assert.deepEqual((await t.sincronizar()).corpo.imported, 2);
  const { id } = await t.avaliacao(joana.reviewId);
  await t.aceitar(id, "Obrigado, Joana!");
  const r = await t.publicar(id);
  assert.equal(r.status, 200, JSON.stringify(r.corpo));
  assert.equal(t.google.de(joana.reviewId)!.resposta, "Obrigado, Joana!");
  assert.equal(t.google.de(pedro.reviewId)!.resposta, undefined);
  assert.equal((await t.sql("SELECT is_published FROM responses WHERE id = $1", [id]))[0].is_published, true);
});

test("respostas que o negócio já deu no Google chegam com a avaliação e não contam como «por responder»", async () => {
  t.google.por({ ...joana, resposta: "Obrigado pela visita!" }, pedro);
  await t.sincronizar();
  const linha = await t.avaliacao(joana.reviewId);
  assert.equal(linha.external_response_text, "Obrigado pela visita!");
  assert.ok(linha.external_response_at);
  const porResponder = (await t.pedir("GET", "/api/inbox?status=pending")).corpo.items.map((i: any) => i.author_name);
  assert.deepEqual(porResponder, ["Pedro Neves"]);
});

test("não apaga a resposta que o dono deu entretanto no próprio Google", async () => {
  t.google.por(joana);
  await t.sincronizar();
  const { id } = await t.avaliacao(joana.reviewId);
  await t.aceitar(id, "Resposta da IA");
  t.google.de(joana.reviewId)!.resposta = "Escrita pelo dono no Google";
  const r = await t.publicar(id);
  assert.equal(r.status, 409);
  assert.match(r.corpo.message, /já tem uma resposta no Google/);
  assert.equal(t.google.de(joana.reviewId)!.resposta, "Escrita pelo dono no Google");
  assert.equal((await t.avaliacao(joana.reviewId)).external_response_text, "Escrita pelo dono no Google"); // passa a aparecer na app
});

test("se a mesma resposta já lá está (o pedido anterior passou mas a ligação caiu), fica como publicada", async () => {
  t.google.por(joana);
  await t.sincronizar();
  const { id } = await t.avaliacao(joana.reviewId);
  await t.aceitar(id, "Obrigado, Joana!");
  t.google.de(joana.reviewId)!.resposta = "Obrigado, Joana!";
  assert.equal((await t.publicar(id)).status, 200);
  assert.equal((await t.sql("SELECT is_published FROM responses WHERE id = $1", [id]))[0].is_published, true);
  assert.equal(t.google.pedidos.some((p) => p.startsWith("PUT")), false);
});

test("avaliações guardadas antes desta correção recebem o nome completo na sincronização seguinte, sem repetir", async () => {
  t.google.por(joana);
  await t.sql("INSERT INTO reviews (id, establishment_id, platform, external_id, author_name, rating, review_text) VALUES (104, 10, 'google', $1, 'Joana Lopes', 5, $2)", [joana.reviewId, joana.texto]);
  await t.aceitar(104, "Obrigado, Joana!");
  const antes = await t.publicar(104);
  assert.equal(antes.status, 409);
  assert.match(antes.corpo.message, /Sincronizar Google/);
  assert.equal((await t.sincronizar()).corpo.imported, 0);
  assert.equal((await t.sql("SELECT count(*)::int AS n FROM reviews"))[0].n, 1);
  assert.equal((await t.publicar(104)).status, 200);
  assert.equal(t.google.de(joana.reviewId)!.resposta, "Obrigado, Joana!");
});

test("retirar apaga mesmo a resposta no Google; sem o nome completo recusa, em vez de dizer que retirou", async () => {
  t.google.por(joana);
  await t.sincronizar();
  const { id } = await t.avaliacao(joana.reviewId);
  await t.aceitar(id, "Obrigado, Joana!");
  await t.publicar(id);
  await t.sql("UPDATE reviews SET external_name = NULL");
  assert.equal((await t.retirar(id)).status, 409);
  assert.equal(t.google.de(joana.reviewId)!.resposta, "Obrigado, Joana!");
  await t.sincronizar();
  assert.equal((await t.retirar(id)).status, 200);
  assert.equal(t.google.de(joana.reviewId)!.resposta, undefined);
  // Depois de retirada volta a «por responder»: a nossa resposta não pode ter ficado como «resposta do Google».
  assert.equal((await t.pedir("GET", "/api/inbox?status=pending")).corpo.total, 1);
});

test("resposta recusada pela moderação do Google não conta como dada; avaliação editada pelo cliente é atualizada", async () => {
  t.google.por({ ...joana, resposta: "Texto com telefone", estadoResposta: "REJECTED" }, pedro);
  await t.sincronizar();
  assert.equal((await t.avaliacao(joana.reviewId)).external_response_text, null);
  Object.assign(t.google.de(pedro.reviewId)!, { estrelas: "FIVE", texto: "Voltei e foi muito melhor." });
  assert.equal((await t.sincronizar()).corpo.imported, 0);
  const linha = await t.avaliacao(pedro.reviewId);
  assert.deepEqual([linha.rating, linha.review_text, linha.sentiment], [5, "Voltei e foi muito melhor.", "positive"]);
  // O dono apagou a resposta no Google: a avaliação volta a ficar por responder.
  t.google.de(joana.reviewId)!.estadoResposta = "APPROVED"; await t.sincronizar();
  assert.equal((await t.avaliacao(joana.reviewId)).external_response_text, "Texto com telefone");
  delete t.google.de(joana.reviewId)!.resposta; await t.sincronizar();
  assert.equal((await t.avaliacao(joana.reviewId)).external_response_text, null);
});

test("avaliação que o cliente apagou no Google: diz isso, não «tente outra vez»", async () => {
  t.google.por(joana);
  await t.sincronizar();
  const { id } = await t.avaliacao(joana.reviewId);
  await t.aceitar(id, "Obrigado, Joana!");
  t.google.avaliacoes.clear();
  const r = await t.publicar(id);
  assert.equal(r.status, 404);
  assert.match(r.corpo.message, /já não existe no Google/);
});

test("se o Google falhar, a sincronização e a publicação dizem que falharam", async () => {
  t.google.por(joana);
  await t.sincronizar();
  const { id } = await t.avaliacao(joana.reviewId);
  await t.aceitar(id, "Obrigado, Joana!");
  t.google.avariado = 503;
  const s = await t.sincronizar();
  assert.equal(s.status, 502, "antes dizia «Sincronização concluída»");
  assert.match(s.corpo.error, /Não foi possível sincronizar/);
  assert.equal((await t.publicar(id)).status, 502);
  assert.equal((await t.sql("SELECT is_published FROM responses WHERE id = $1", [id]))[0].is_published, false);
});

test("um restaurante com 600 avaliações sincroniza com poucas consultas à base de dados", async () => {
  t.google.por(...Array.from({ length: 600 }, (_, i) => ({ reviewId: `r${i}`, autor: `Cliente ${i}`, estrelas: "FOUR", texto: `Texto ${i}` })));
  const primeira = await t.contar(t.sincronizar);
  assert.equal((await t.sql("SELECT count(*)::int AS n FROM reviews"))[0].n, 600);
  const seguinte = await t.contar(t.sincronizar);
  // Antes: 1 consulta por avaliação em todas as sincronizações, mais 1 por cada nova (mais de 1200 na primeira).
  assert.ok(primeira < 25 && seguinte < 25, `primeira: ${primeira}, seguinte: ${seguinte}`);
});

const publicada = async (id: number) => (await t.sql("SELECT is_published FROM responses WHERE id = $1", [id]))[0].is_published;
/** Avaliação da Joana com a resposta «Obrigado, Joana!» publicada por esta app há `horas`. */
async function joanaRespondida(horas: number) {
  t.google.por(joana);
  await t.sincronizar();
  const { id } = await t.avaliacao(joana.reviewId);
  await t.aceitar(id, "Obrigado, Joana!");
  assert.equal((await t.publicar(id)).status, 200);
  await t.sql("UPDATE responses SET published_at = now() - $1::int * interval '1 hour'", [horas]);
  return id;
}

test("depois de publicar pela app, a sincronização vê o que o dono faz à resposta no Google", async () => {
  const id = await joanaRespondida(2);
  await t.sincronizar();
  assert.equal(await publicada(id), true); // igual nos dois lados: nada muda
  t.google.de(joana.reviewId)!.resposta = "Obrigado, Joana! Até\nbreve."; // o dono mudou-a
  await t.sincronizar();
  assert.equal(await publicada(id), false);
  assert.equal((await t.avaliacao(joana.reviewId)).external_response_text, "Obrigado, Joana! Até\nbreve.");
  assert.equal((await t.pedir("GET", "/api/inbox?status=pending")).corpo.total, 0);
  delete t.google.de(joana.reviewId)!.resposta; // e depois apagou-a
  await t.sincronizar();
  assert.equal((await t.pedir("GET", "/api/inbox?status=pending")).corpo.total, 1); // volta a «por responder», com a nossa resposta pronta a publicar
  assert.equal((await t.publicar(id)).status, 200);
});

test("acabada de publicar e ainda fora da lista do Google: não a dá como apagada", async () => {
  const id = await joanaRespondida(0);
  delete t.google.de(joana.reviewId)!.resposta;
  await t.sincronizar();
  assert.equal(await publicada(id), true);
  await t.sql("UPDATE responses SET published_at = now() - interval '2 hours'");
  await t.sincronizar();
  assert.equal(await publicada(id), false);
});

test("retirar não apaga a versão que o dono escreveu no Google; se ele já a apagou, fica só retirada", async () => {
  const id = await joanaRespondida(0);
  t.google.de(joana.reviewId)!.resposta = "Versão do dono";
  const r = await t.retirar(id);
  assert.equal(r.status, 409);
  assert.match(r.corpo.message, /foi alterada no Google/);
  assert.equal(t.google.de(joana.reviewId)!.resposta, "Versão do dono");
  assert.equal((await t.avaliacao(joana.reviewId)).external_response_text, "Versão do dono");
  await t.limpar();
  const outra = await joanaRespondida(0);
  delete t.google.de(joana.reviewId)!.resposta;
  assert.equal((await t.retirar(outra)).status, 200);
  assert.equal(await publicada(outra), false);
});

test("a ligação caiu depois de o Google aceitar: a sincronização reconhece a nossa resposta e deixa retirá-la", async () => {
  t.google.por(joana);
  await t.sincronizar();
  const { id } = await t.avaliacao(joana.reviewId);
  await t.aceitar(id, "Obrigado, Joana!");
  t.google.de(joana.reviewId)!.resposta = "Obrigado,  Joana!\n"; // chegou lá, mas a app não ficou a saber
  await t.sincronizar();
  assert.equal(await publicada(id), true);
  assert.equal((await t.avaliacao(joana.reviewId)).external_response_text, null);
  assert.equal((await t.retirar(id)).status, 200);
  assert.equal(t.google.de(joana.reviewId)!.resposta, undefined);
});

test("resposta nossa recusada pela moderação do Google: deixa de constar como publicada e a app diz porquê", async () => {
  const id = await joanaRespondida(2);
  t.google.de(joana.reviewId)!.estadoResposta = "REJECTED";
  await t.sincronizar();
  assert.equal(await publicada(id), false);
  const r = await t.publicar(id);
  assert.equal(r.status, 409);
  assert.match(r.corpo.message, /O Google recusou esta resposta/);
});

for (const plataforma of ["facebook", "instagram"]) test(`dois pedidos ao mesmo tempo publicam um só comentário no ${plataforma}; se falhar, pode tentar-se outra vez`, async () => {
  await t.sql("INSERT INTO reviews (id, establishment_id, platform, external_id, author_name, review_text) VALUES (400, 10, $1, 'p1_77', 'Rui Dias', 'Gostei.')", [plataforma]);
  await t.aceitar(400, "Obrigado, Rui!");
  t.facebook.avariado = true;
  assert.equal((await t.publicar(400)).status, 502);
  t.facebook.avariado = false;
  const estados = (await Promise.all([t.publicar(400), t.publicar(400)])).map((r) => r.status);
  assert.deepEqual(estados.sort(), [200, 409]);
  assert.deepEqual(t.facebook.comentarios, ["Obrigado, Rui!"]);
  assert.equal((await t.retirar(400)).status, 200);
  assert.equal(t.facebook.apagado, "comentario-1"); // o comentário certo ficou guardado
});

test("avaliação já respondida no Google: sai das pendentes, conta na taxa de resposta e as regras automáticas não lhe tocam", async () => {
  t.google.por({ ...joana, resposta: "Escrita pelo dono" }, pedro);
  await t.sincronizar();
  for (const { reviewId } of [joana, pedro]) {
    const { id } = await t.avaliacao(reviewId);
    await t.sql("INSERT INTO responses (id, review_id, user_id, response_text, approval_status, is_published, created_at) VALUES ($1, $1, 1, 'Rascunho', 'pending', false, now())", [id]);
  }
  const pendentes = (await t.pedir("GET", "/api/reviews-ai/pending")).corpo.items.map((i: any) => i.reviewText);
  assert.deepEqual(pendentes, [pedro.texto]);
  await t.sql("DELETE FROM responses");
  assert.equal((await t.pedir("GET", "/api/analytics/dashboard")).corpo.responseRate, 50);
  const { automationService } = await import("../server/services/automation-service.ts");
  await t.sql("UPDATE users SET subscription_plan = 'trial' WHERE id = 1"); // plano sem respostas automáticas: só marca as que viu
  const vistas = await automationService.processNewReviewsBatch();
  await t.sql("UPDATE users SET subscription_plan = 'pro' WHERE id = 1");
  assert.equal(vistas.skippedPlan, 1, JSON.stringify(vistas));
  assert.ok((await t.avaliacao(pedro.reviewId)).automation_checked_at);
  assert.equal((await t.avaliacao(joana.reviewId)).automation_checked_at, null);
});

test("ligar o Google ao segundo negócio da conta: o fim da ligação diz a qual pertence", async () => {
  const r = await t.pedir("GET", `/api/platforms/callback/google?state=${"11".repeat(16)}&code=x`);
  assert.equal(r.status, 302);
  const ticket = /platformConnect=google&status=finish&ticket=([0-9a-f]{64})$/.exec(r.destino!)![1];
  const fim = await t.pedir("POST", "/api/platforms/finish", { ticket });
  assert.deepEqual(fim.corpo, { platform: "google", status: "connected", establishmentId: 11 });
  assert.equal((await t.sql("SELECT status FROM social_platform_connections WHERE establishment_id = 11"))[0].status, "connected");
});

test("ninguém publica na avaliação de outra conta", async () => {
  t.google.por(joana);
  await t.sincronizar();
  const { id } = await t.avaliacao(joana.reviewId);
  await t.aceitar(id, "Obrigado, Joana!");
  assert.equal((await t.pedir("POST", `/api/inbox/${id}/publish`, { responseId: id }, 2)).status, 404);
  assert.equal(t.google.de(joana.reviewId)!.resposta, undefined);
});

/** Uma noite do agendamento: cada pedido ao Google demora 10 s (os dois primeiros são contas e locais). Devolve quantas entraram. */
const noite = async (prazo: number) => {
  const { reviewSyncService } = await import("../server/services/review-sync-service.ts");
  const relogio = Date.now, responder = t.google.responder.bind(t.google);
  let avanco = 0;
  Date.now = () => relogio() + avanco;
  t.google.responder = (...pedido) => { avanco += 10_000; return responder(...pedido); };
  try {
    const [{ meta }] = await t.sql("SELECT meta FROM social_platform_connections WHERE id = 1");
    return (await reviewSyncService.syncConnections([{ id: 1, establishmentId: 10, platform: "google", meta }], { deadline: Date.now() + prazo * 1000 })).total;
  } finally {
    Date.now = relogio;
    t.google.responder = responder;
  }
};
const muitas = (n: number, de: string) => Array.from({ length: n }, (_, i) => ({ reviewId: `${de}-${i}`, autor: `Cliente ${i}`, estrelas: "FIVE", texto: "Bom." }));
const ultima = async () => (await t.sql("SELECT last_sync_at, meta FROM social_platform_connections WHERE id = 1"))[0];

// 15 s: o prazo acaba ainda antes da primeira página. A ligação ficava marcada como sincronizada sem ter lido nada.
for (const prazo of [15, 25]) test(`sincronização com ${prazo} s: lê sempre a primeira página, não pede mais depois do prazo e marca a ligação`, async () => {
  t.google.por(...muitas(120, "AbFvOq"));
  assert.equal(await noite(prazo), 50);
  const { last_sync_at, meta } = await ultima();
  assert.ok(last_sync_at, "sem a marca, esta ligação era a primeira outra vez na noite seguinte");
  assert.equal(meta.lastSync.partial, true);
  assert.equal((await t.sincronizar()).corpo.imported, 70); // sem prazo, entra o resto
  assert.equal((await ultima()).meta.lastSync.partial, undefined);
});

test("conta Google com muitos locais: cada noite continua onde a anterior parou", async () => {
  const locais = ["222", "333", "444", "555"];
  for (const local of locais) t.google.porEm(local, ...muitas(1, local));
  assert.equal(await noite(35), 2);
  assert.equal(await noite(35), 2, "a segunda noite voltou a ler os mesmos dois locais");
  for (const local of locais) t.google.porEm(local, { reviewId: `${local}-nova`, autor: "Rita Dias", estrelas: "ONE", texto: "Frio." });
  assert.equal(await noite(35) + await noite(35), 4);
});

test("um local que nem sozinho cabe no prazo não tapa os outros", async () => {
  t.google.por(...muitas(120, "AbFvOq"));
  t.google.porEm("333", ...muitas(1, "333"));
  assert.equal(await noite(35), 100);
  assert.equal(await noite(35), 1);
  assert.ok(await t.avaliacao("333-0"));
});
