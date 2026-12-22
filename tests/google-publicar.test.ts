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

test("contas de demonstração: publicar e retirar funcionam sem falar com o Google", async () => {
  await t.limpar({ mode: "sandbox" });
  await t.sql("INSERT INTO reviews (id, establishment_id, platform, external_id, author_name, rating, review_text) VALUES (300, 10, 'google', 'sandbox:pro:10:0', 'Ana Martins', 5, 'Muito bom.')");
  await t.aceitar(300, "Obrigado, Ana!");
  assert.equal((await t.publicar(300)).status, 200);
  assert.equal((await t.retirar(300)).status, 200);
  assert.equal((await t.sincronizar()).status, 200);
  assert.deepEqual(t.google.pedidos, []);
});

test("ninguém publica na avaliação de outra conta", async () => {
  t.google.por(joana);
  await t.sincronizar();
  const { id } = await t.avaliacao(joana.reviewId);
  await t.aceitar(id, "Obrigado, Joana!");
  assert.equal((await t.pedir("POST", `/api/inbox/${id}/publish`, { responseId: id }, 2)).status, 404);
  assert.equal(t.google.de(joana.reviewId)!.resposta, undefined);
});
