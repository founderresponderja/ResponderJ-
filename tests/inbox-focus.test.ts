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
