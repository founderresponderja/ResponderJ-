// App móvel (RJ-11.3): avaliações guardadas no telemóvel para abrir sem rede (maqueta de 21/12/2026).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MAX_GUARDADAS, eSemRede, horaGuardada, lerGuardado, nomeFicheiro, paraGuardar } from "../mobile/src/lib/sem-rede.ts";

// Dados inventados.
const item = (id: number) => ({ id, platform: "google", author_name: "Joana Lopes", rating: 5, review_text: "Ótimo." }) as any;

test("guarda e lê a lista da mesma conta e do mesmo filtro", () => {
  const texto = paraGuardar("user_a", "pending", [item(1), item(2)], 2, new Date("2026-12-21T14:32:00Z"));
  const g = lerGuardado(texto, "user_a", "pending");
  assert.ok(g);
  assert.deepEqual(g!.itens.map((i) => i.id), [1, 2]);
  assert.equal(g!.total, 2);
});

test("outra conta nunca lê a lista guardada (sessão expirada com a app fechada e entrou outra pessoa)", () => {
  const texto = paraGuardar("user_a", "pending", [item(1)], 1);
  assert.equal(lerGuardado(texto, "user_b", "pending"), null);
  assert.equal(lerGuardado(texto, null, "pending"), null);
  assert.equal(lerGuardado(texto, undefined, "pending"), null);
});

test("cada filtro tem o seu ficheiro e não se misturam", () => {
  assert.notEqual(nomeFicheiro("pending"), nomeFicheiro(""));
  assert.notEqual(nomeFicheiro(""), nomeFicheiro("responded"));
  const texto = paraGuardar("user_a", "pending", [item(1)], 1);
  assert.equal(lerGuardado(texto, "user_a", "responded"), null);
});

test("ficheiro estragado, vazio ou de outra versão é ignorado", () => {
  assert.equal(lerGuardado("{nao e json", "user_a", "pending"), null);
  assert.equal(lerGuardado("", "user_a", "pending"), null);
  assert.equal(lerGuardado(null, "user_a", "pending"), null);
  const outra = JSON.stringify({ ...JSON.parse(paraGuardar("user_a", "pending", [item(1)], 1)), v: 99 });
  assert.equal(lerGuardado(outra, "user_a", "pending"), null);
});

test(`guarda no máximo ${MAX_GUARDADAS} avaliações`, () => {
  const muitas = Array.from({ length: MAX_GUARDADAS + 30 }, (_, i) => item(i + 1));
  const g = lerGuardado(paraGuardar("user_a", "", muitas, 500), "user_a", "");
  assert.equal(g!.itens.length, MAX_GUARDADAS);
  assert.equal(g!.total, 500);
});

test("só conta como «sem rede» o erro sem resposta do servidor", () => {
  assert.equal(eSemRede(new TypeError("Network request failed")), true);
  assert.equal(eSemRede(new Error("Clerk: failed to fetch token")), true);
  const doServidor = Object.assign(new Error("Sem créditos."), { status: 402 });
  assert.equal(eSemRede(doServidor), false); // há rede: mostra a mensagem do servidor
});

test("hora da faixa no formato 14:32", () => {
  const d = new Date(2026, 11, 21, 9, 5);
  assert.equal(horaGuardada(d.toISOString()), "09:05");
});

test("o guardado é apagado ao sair da conta", () => {
  const conta = readFileSync(new URL("../mobile/src/lib/conta.ts", import.meta.url), "utf8");
  assert.match(conta, /apagarGuardado\(\)/);
  const layout = readFileSync(new URL("../mobile/src/app/_layout.tsx", import.meta.url), "utf8");
  assert.match(layout, /import '@\/lib\/sem-rede-disco'/); // sem isto a limpeza do disco não fica registada
});

test("sair da conta apaga o disco e tira o estado «sem rede»", async () => {
  const m = await import("../mobile/src/lib/sem-rede.ts");
  let apagado = 0;
  m.registarApagarDisco(() => { apagado++; });
  m.marcarSemRede(true);
  m.apagarGuardado();
  assert.equal(apagado, 1);
  assert.equal(m.estaSemRede(), false);
});
