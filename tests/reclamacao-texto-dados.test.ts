// RJ-13.1 (maqueta aprovada a 17/12/2026): os dados da ficha do Livro de Reclamações (PDF) são lidos sem IA;
// o título dizia «que a IA leu». O texto novo é certo com e sem IA.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../components/ComplaintDetail.tsx", import.meta.url), "utf8");

test("o título dos dados do consumidor não diz que foi a IA a ler", () => {
  assert.match(src, /t\('Confirme os dados lidos da notificação', 'Check the details read from the notice', 'Confirme los datos leídos del aviso'\)/);
  assert.doesNotMatch(src, /que a IA leu|the AI read|que la IA leyó/);
});
