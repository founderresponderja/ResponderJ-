// App: a memória de avaliações e gerações do Social apaga-se quando a conta muda (sair, entrar
// noutra conta, sessão expirada). Antes ficava: num telemóvel com duas contas, a segunda podia
// abrir uma avaliação da primeira (revisão do PR #161).
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { contaMudou, limparDadosDaConta } from "../mobile/src/lib/conta.ts";
import { guardarItens, itemEmCache } from "../mobile/src/lib/inbox.ts";
import { guardarGeracao, geracaoEmCache } from "../mobile/src/lib/social.ts";

describe("contaMudou", () => {
  test("ao abrir a app não apaga nada", () => {
    assert.equal(contaMudou(undefined, "user_a"), false);
    assert.equal(contaMudou(undefined, null), false);
  });
  test("sair, entrar noutra conta, sessão expirada: apaga", () => {
    assert.equal(contaMudou("user_a", null), true);
    assert.equal(contaMudou("user_a", undefined), true);
    assert.equal(contaMudou("user_a", "user_b"), true);
    assert.equal(contaMudou(null, "user_b"), true);
  });
  test("a mesma conta: não apaga", () => {
    assert.equal(contaMudou("user_a", "user_a"), false);
    assert.equal(contaMudou(null, null), false);
  });
});

test("limparDadosDaConta apaga avaliações e gerações", () => {
  guardarItens([{ id: 9001 } as any]);
  guardarGeracao({ id: 9002 } as any);
  assert.ok(itemEmCache(9001));
  assert.ok(geracaoEmCache(9002));
  limparDadosDaConta();
  assert.equal(itemEmCache(9001), undefined);
  assert.equal(geracaoEmCache(9002), undefined);
});

test("a raiz da app vigia a conta (cobre todos os caminhos, não só o botão «Terminar sessão»)", () => {
  const layout = readFileSync(new URL("../mobile/src/app/_layout.tsx", import.meta.url), "utf8");
  assert.match(layout, /if \(contaMudou\(anterior\.current, userId\)\) limparDadosDaConta\(\);/);
  assert.match(layout, /<ClerkProvider[^>]*>\s*<LimparAoMudarDeConta \/>/);
});
