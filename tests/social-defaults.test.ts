// Módulo Social: o tom e a língua de «Criar posts» depois de gravar um perfil.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { defaultsAfterProfileSave } from "../shared/social-defaults.ts";

describe("pré-escolhas de «Criar posts» depois de gravar o perfil", () => {
  test("Agência grava o perfil base com um negócio escolhido: NÃO aplica o tom do base, volta a ler o do negócio", () => {
    const d = defaultsAfterProfileSave(5, { establishmentId: null, effective: { tone: "professional", language: "en" } });
    assert.deepEqual(d, { kind: "refetch", establishmentId: 5 });
  });
  test("grava o perfil do próprio negócio da criação: aplica o efetivo gravado", () => {
    assert.deepEqual(
      defaultsAfterProfileSave(5, { establishmentId: 5, effective: { tone: "warm", language: "pt-PT" } }),
      { kind: "apply", defaults: { tone: "warm", language: "pt-PT" } },
    );
  });
  test("conta sem Agência (perfil da conta = criação): aplica", () => {
    assert.equal(defaultsAfterProfileSave(null, { establishmentId: null, effective: { tone: "warm" } }).kind, "apply");
  });
});
