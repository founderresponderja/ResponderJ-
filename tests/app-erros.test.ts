// Erros na app (22/12/2026): o ecrã de Definições mostrou «Unable to get Firebase Messaging instance…» a quem ligou as notificações.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { ApiError, textoDoErro } from "../mobile/src/lib/errors.ts";

test("app: só se mostram as mensagens do servidor; os erros técnicos, em inglês, dão a frase da app", () => {
  assert.equal(textoDoErro(new ApiError(409, "Esse local já está ligado a A Horta."), "Não foi possível ligar."), "Esse local já está ligado a A Horta.");
  for (const tecnico of [new Error("Unable to get Firebase Messaging instance."), new TypeError("Network request failed"), "texto solto", undefined, new ApiError(500, "")])
    assert.equal(textoDoErro(tecnico, "Não foi possível ligar."), "Não foi possível ligar.");
});

test("app: nenhum ecrã mostra a mensagem de um erro sem passar por aí", () => {
  const pasta = new URL("../mobile/src/app/", import.meta.url);
  const ecras = readdirSync(pasta, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".tsx"));
  assert.ok(ecras.length > 5);
  assert.deepEqual(ecras.filter((f) => /\be(rr(or)?)?\.message\b/.test(readFileSync(new URL(f.split("/").map(encodeURIComponent).join("/"), pasta), "utf8"))), []);
});

test("app: lê a mensagem do servidor venha em «message» ou em «error»", () => {
  assert.match(readFileSync(new URL("../mobile/src/lib/api.ts", import.meta.url), "utf8"), /\?\.message \|\| \(data as \{ error\?: string \} \| null\)\?\.error/);
});
