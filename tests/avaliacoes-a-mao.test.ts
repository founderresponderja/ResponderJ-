// Avaliações escritas à mão: as plataformas sem ligação direta que o site mostra têm de ser aceites pelo servidor.
import { test, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { arrancar } from "./setup/google-api.ts";
import { MANUAL_PLATFORMS } from "../shared/publish-modes.ts";

const t = await arrancar();
after(t.fechar);
beforeEach(() => t.limpar());

test("todas as plataformas se podem escrever à mão e aparecem na Caixa de entrada", async () => {
  for (const platform of MANUAL_PLATFORMS) {
    const r = await t.pedir("POST", "/api/inbox/manual", { platform, authorName: "Joana Lopes", rating: 4, reviewText: "Simpáticos e rápidos.", establishmentId: 10 });
    assert.ok(r.status < 300, `${platform}: ${r.status} ${JSON.stringify(r.corpo)}`);
  }
  const guardadas = (await t.sql("SELECT platform FROM reviews WHERE establishment_id = 10 AND external_id LIKE 'manual:%'")).map((r) => r.platform).sort();
  assert.deepEqual(guardadas, [...MANUAL_PLATFORMS].sort());
  const caixa = await t.pedir("GET", "/api/inbox?page=1&pageSize=50&establishmentId=10");
  assert.equal(caixa.corpo.total, MANUAL_PLATFORMS.length);
});

test("uma plataforma que não existe é recusada", async () => {
  assert.equal((await t.pedir("POST", "/api/inbox/manual", { platform: "outra", rating: 4, reviewText: "Olá.", establishmentId: 10 })).status, 400);
});
