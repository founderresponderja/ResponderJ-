// RJ-11.6: o mesmo erro mostrado outra vez tem de voltar a ser lido pelo leitor de ecrã.
// Antes, o React juntava setErro(null) + setErro(mensagem) e o texto, igual, não mudava:
// o VoiceOver (useEffect com [children]) e o TalkBack (liveRegion) ficavam calados.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { anunciarAgora } from "../mobile/src/lib/anunciar-erro.ts";

const root = new URL("../mobile/src/", import.meta.url).pathname;
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? files(p) : p.endsWith(".tsx") ? [p] : []; });

const ERRO = "Escreva o seu email.";

describe("anunciarAgora", () => {
  test("iPhone: anuncia ao aparecer, ao mudar e quando o mesmo erro volta", () => {
    assert.equal(anunciarAgora(null, { texto: ERRO, vez: 1 }, "ios"), true);
    assert.equal(anunciarAgora({ texto: ERRO, vez: 1 }, { texto: "Outro erro.", vez: 2 }, "ios"), true);
    assert.equal(anunciarAgora({ texto: ERRO, vez: 1 }, { texto: ERRO, vez: 2 }, "ios"), true);
  });

  test("iPhone: não repete sem novo erro (outra renderização do mesmo ecrã)", () => {
    assert.equal(anunciarAgora({ texto: ERRO, vez: 1 }, { texto: ERRO, vez: 1 }, "ios"), false);
  });

  test("Android: só o mesmo texto mostrado outra vez (a liveRegion trata do resto, sem ler duas vezes)", () => {
    assert.equal(anunciarAgora({ texto: ERRO, vez: 1 }, { texto: ERRO, vez: 2 }, "android"), true);
    assert.equal(anunciarAgora(null, { texto: ERRO, vez: 1 }, "android"), false);
    assert.equal(anunciarAgora({ texto: ERRO, vez: 1 }, { texto: "Outro erro.", vez: 2 }, "android"), false);
    assert.equal(anunciarAgora({ texto: ERRO, vez: 1 }, { texto: ERRO, vez: 1 }, "android"), false);
  });
});

test("useErro conta cada erro mostrado e não conta o apagar", () => {
  const src = readFileSync(join(root, "lib/use-erro.ts"), "utf8");
  assert.match(src, /vez: mensagem \? e\.vez \+ 1 : e\.vez/);
});

test("TextoErro anuncia quando muda o texto OU a vez", () => {
  const ui = readFileSync(join(root, "components/ui.tsx"), "utf8");
  const i = ui.indexOf("export function TextoErro(");
  assert.ok(i >= 0, "TextoErro não encontrado");
  const bloco = ui.slice(i, ui.indexOf("\n}\n", i));
  assert.match(bloco, /anunciarAgora\(anterior\.current, atual, Platform\.OS\)/);
  assert.match(bloco, /\}, \[children, vez\]\);/);
});

test("todos os TextoErro dos ecrãs recebem a vez de useErro", () => {
  let vistos = 0;
  const sem: string[] = [];
  for (const f of files(root)) {
    if (f.endsWith("components/ui.tsx")) continue;
    const src = readFileSync(f, "utf8");
    for (const m of src.matchAll(/<TextoErro\b[^>]*>/g)) {
      vistos++;
      if (!/\bvez=\{/.test(m[0])) sem.push(`${relative(root, f)}: ${m[0]}`);
    }
  }
  assert.ok(vistos >= 6, `só ${vistos} TextoErro encontrados`);
  assert.deepEqual(sem, []);
});
