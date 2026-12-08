// Revisão Graphify do #127 (08/12/2026): na agência, «Rever na Caixa de entrada» abria a
// avaliação filtrada pelo cliente errado (caixa vazia), e Plataformas listava as avaliações
// de todos os clientes em vez das do cliente escolhido.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { clientForReview } from "../shared/inbox-focus.ts";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("avaliação de outro cliente da agência: a caixa muda para esse cliente", () => {
  assert.equal(clientForReview(10, 20, [10, 20]), 20);
});

test("avaliação do negócio da própria conta com um cliente escolhido: mostra todos os negócios", () => {
  assert.equal(clientForReview(10, 5, [10, 20]), null);
});

test("já no cliente certo, ou sem negócio conhecido: não muda", () => {
  assert.equal(clientForReview(10, 10, [10, 20]), 10);
  assert.equal(clientForReview(10, null, [10, 20]), 10);
  assert.equal(clientForReview(null, 5, []), null);
});

test("Plataformas pede só as avaliações pendentes do cliente escolhido", () => {
  const p = read("components/PlatformList.tsx");
  assert.match(p, /\/api\/reviews-ai\/pending\$\{query\}/);
  assert.match(p, /\}, \[clerkUserId, establishmentId, getToken\]\);/);
  const r = read("server/routes/reviews-ai.ts");
  assert.match(r, /establishmentId: reviews\.establishmentId,/);
  assert.match(r, /establishmentFilter \? \[eq\(reviews\.establishmentId, establishmentFilter\)\] : \[\]/);
});

// 2.ª revisão Graphify do #127: pedidos antigos e lentos apagavam o resultado do mais recente.
import { createLatestGuard } from "../shared/latest-request.ts";

test("só o pedido mais recente conta", () => {
  const g = createLatestGuard();
  const umaAvaliacao = g.start();
  const todas = g.start();
  assert.equal(g.isLatest(umaAvaliacao), false);
  assert.equal(g.isLatest(todas), true);
});

test("Caixa de entrada e Plataformas ignoram respostas de pedidos antigos", () => {
  const inbox = read("components/Inbox.tsx");
  assert.match(inbox, /const requestId = inboxRequests\.current\.start\(\);/);
  assert.match(inbox, /if \(!inboxRequests\.current\.isLatest\(requestId\)\) return;\s*setItems\(data\.items\);/);
  const plat = read("components/PlatformList.tsx");
  assert.match(plat, /const requestId = pendingRequests\.current\.start\(\);/);
  assert.match(plat, /if \(!pendingRequests\.current\.isLatest\(requestId\)\) return;\s*setPendingItems/);
});

// Revisor de PR (08/12/2026): no telemóvel, trocar de cliente com uma avaliação aberta a partir de
// Plataformas deixava a caixa vazia e sem botão para sair.
test("trocar de negócio desliga a avaliação pedida e «Ver todas» aparece também no telemóvel", () => {
  const s = read("components/Inbox.tsx");
  assert.match(s, /if \(focusReviewId && establishmentId !== focusEstablishmentRef\.current\) \{\s*setFocusReviewId\(null\);/);
  assert.match(s, /focusEstablishmentRef\.current = establishmentId;\s*setFocusReviewId\(openReviewId\);/);
  assert.doesNotMatch(s, /onClick=\{showAllReviews\}\s*className="hidden md:flex/);
});
