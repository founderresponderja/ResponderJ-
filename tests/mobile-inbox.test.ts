// App móvel (RJ-11.3): as regras da caixa de entrada são as mesmas do site.
import { test } from "node:test";
import assert from "node:assert/strict";
import { modoPublicacao, estadoDe, estrelas, nomePlataforma, urlAssistido } from "../mobile/src/lib/inbox.ts";
import { nomePlano } from "../mobile/src/lib/plans.ts";
import { assistedUrlFor, MANUAL_PLATFORMS, PLATFORM_LABELS, publishModeFor } from "../shared/publish-modes.ts";
import { PLANS, PLAN_KEYS } from "../shared/plans.ts";

test("modo de publicação igual ao do site", () => {
  const casos: Array<[string, string | null]> = [
    ["google", "accounts/1/locations/2/reviews/3"], ["facebook", "123_456"], ["tripadvisor", "abc"],
    ["booking", "x"], ["google", "manual:9"], ["google", null], ["instagram", "z"],
  ];
  for (const [p, ext] of casos) assert.equal(modoPublicacao(p, ext), publishModeFor(p, ext), `${p} ${ext}`);
});

test("nomes e páginas das plataformas iguais aos do site", () => {
  for (const p of MANUAL_PLATFORMS) assert.deepEqual([nomePlataforma(p), urlAssistido(p)], [PLATFORM_LABELS[p], assistedUrlFor(p)], p);
});

test("nomes dos planos iguais aos do site (a app mostrava «Pro»)", () => {
  for (const k of PLAN_KEYS) assert.equal(nomePlano(k), PLANS[k].label);
});

test("estado da avaliação", () => {
  assert.equal(estadoDe({ is_published: false, external_response_text: null, response_id: null, approval_status: null }), "por-responder");
  assert.equal(estadoDe({ is_published: false, external_response_text: null, response_id: 4, approval_status: "pending" }), "rascunho");
  assert.equal(estadoDe({ is_published: false, external_response_text: null, response_id: 4, approval_status: "edited" }), "aprovada");
  assert.equal(estadoDe({ is_published: true, external_response_text: null, response_id: 4, approval_status: "approved" }), "publicada");
  assert.equal(estadoDe({ is_published: null, external_response_text: "Obrigado!", response_id: null, approval_status: null }), "publicada");
});

test("estrelas: visíveis e ditas pelo leitor de ecrã", () => {
  assert.deepEqual(estrelas(4), { visivel: "★★★★☆", falado: "4 de 5 estrelas" });
  assert.equal(estrelas(null).falado, "sem classificação");
  assert.equal(nomePlataforma("tripadvisor"), "TripAdvisor");
});
