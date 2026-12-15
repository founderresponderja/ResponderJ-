// RJ-11.6: o mesmo erro mostrado outra vez tem de voltar a ser lido pelo leitor de ecrã.
// Antes, o React juntava setErro(null) + setErro(mensagem) e o texto, igual, não mudava:
// o VoiceOver (useEffect com [children]) e o TalkBack (liveRegion) ficavam calados.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";
import { anunciarAgora, proximoErro, type EstadoErro } from "../mobile/src/lib/anunciar-erro.ts";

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

test("useErro: o mesmo erro depois de apagar (null) conta como novo, e o apagar não conta", () => {
  // Como o React aplica setErro(null) + setErro(msg) em sequência na mesma atualização.
  let e: EstadoErro = { texto: null, vez: 0 };
  e = proximoErro(e, ERRO);
  e = proximoErro(proximoErro(e, null), ERRO);
  assert.deepEqual(e, { texto: ERRO, vez: 2 });
  assert.deepEqual(proximoErro(e, null), { texto: null, vez: 2 });
  // E com isso o leitor de ecrã volta a ler nos dois sistemas.
  assert.equal(anunciarAgora({ texto: ERRO, vez: 1 }, { texto: ERRO, vez: e.vez }, "ios"), true);
  assert.equal(anunciarAgora({ texto: ERRO, vez: 1 }, { texto: ERRO, vez: e.vez }, "android"), true);
});

test("useErro devolve [texto, setErro, vez] e usa proximoErro", () => {
  const src = readFileSync(join(root, "lib/use-erro.ts"), "utf8");
  assert.match(src, /setEstado\(\(e\) => proximoErro\(e, mensagem\)\)/);
  assert.match(src, /return \[estado\.texto, setErro, estado\.vez\];/);
});

test("TextoErro anuncia quando muda o texto OU a vez", () => {
  const ui = readFileSync(join(root, "components/ui.tsx"), "utf8");
  const i = ui.indexOf("export function TextoErro(");
  assert.ok(i >= 0, "TextoErro não encontrado");
  const bloco = ui.slice(i, ui.indexOf("\n}\n", i));
  assert.match(bloco, /anunciarAgora\(anterior\.current, atual, Platform\.OS\)/);
  assert.match(bloco, /\}, \[children, vez\]\);/);
});

// Lido com o analisador do TypeScript: props com «=>» ou «>» não enganam.
const textoErros = (ficheiro: string): { vez: boolean; codigo: string }[] => {
  const sf = ts.createSourceFile(ficheiro, readFileSync(ficheiro, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const out: { vez: boolean; codigo: string }[] = [];
  const ver = (n: ts.Node) => {
    if ((ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) && n.tagName.getText(sf) === "TextoErro") {
      out.push({ vez: n.attributes.properties.some((a) => ts.isJsxAttribute(a) && a.name.getText(sf) === "vez"), codigo: n.getText(sf) });
    }
    ts.forEachChild(n, ver);
  };
  ver(sf);
  return out;
};

test("todos os TextoErro dos ecrãs recebem a vez de useErro", () => {
  let vistos = 0;
  const sem: string[] = [];
  for (const f of files(root)) {
    if (f.endsWith("components/ui.tsx")) continue;
    for (const t of textoErros(f)) {
      vistos++;
      if (!t.vez) sem.push(`${relative(root, f)}: ${t.codigo}`);
    }
  }
  assert.ok(vistos >= 6, `só ${vistos} TextoErro encontrados`);
  assert.deepEqual(sem, []);
});
