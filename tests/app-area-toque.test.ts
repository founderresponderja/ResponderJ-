// Áreas de toque da app: o Android pede pelo menos 48 dp e o iPhone 44 pt.
// «Usar outro email» (ecrã de entrada) tinha só o texto + 8 pt acima e abaixo (~34 pt).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";

const root = new URL("../mobile/src/", import.meta.url).pathname;
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? files(p) : p.endsWith(".tsx") ? [p] : []; });

// Elementos tocáveis, lidos com o analisador do TypeScript (texto com «>» ou chavetas não engana).
const TOCAVEIS = new Set(["Pressable", "TouchableOpacity", "TouchableHighlight", "TouchableWithoutFeedback"]);
type Tocavel = { abertura: string; textos: number; codigo: string };

const tocaveis = (ficheiro: string): Tocavel[] => {
  const src = readFileSync(ficheiro, "utf8");
  const sf = ts.createSourceFile(ficheiro, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const out: Tocavel[] = [];
  const contarTextos = (n: ts.Node): number => {
    let c = 0;
    const ver = (m: ts.Node) => {
      if ((ts.isJsxOpeningElement(m) || ts.isJsxSelfClosingElement(m)) && m.tagName.getText(sf) === "Text") c++;
      ts.forEachChild(m, ver);
    };
    ts.forEachChild(n, ver);
    return c;
  };
  const visitar = (n: ts.Node) => {
    if (ts.isJsxElement(n) && TOCAVEIS.has(n.openingElement.tagName.getText(sf))) {
      out.push({ abertura: n.openingElement.getText(sf), textos: contarTextos(n), codigo: n.getText(sf) });
    } else if (ts.isJsxSelfClosingElement(n) && TOCAVEIS.has(n.tagName.getText(sf))) {
      out.push({ abertura: n.getText(sf), textos: 0, codigo: n.getText(sf) });
    }
    ts.forEachChild(n, visitar);
  };
  visitar(sf);
  return out;
};

const alturaMinima = /\b(minHeight|height): (4[4-9]|[5-9]\d|alturaControlo)\b/;
// Cartões: raio.cartao + padding 14 (28 de margem) + pelo menos duas linhas de texto (> 44).
const eCartao = (t: Tocavel) => /borderRadius: raio\.cartao[^}]*padding: 14/.test(t.abertura) && t.textos >= 2;

test("«Usar outro email» tem área de toque com a altura dos controlos (48)", () => {
  const botoes = tocaveis(join(root, "app/(auth)/sign-in.tsx")).filter((t) => t.codigo.includes("'Usar outro email'"));
  assert.equal(botoes.length, 1, "Pressable de «Usar outro email» não encontrado");
  assert.match(botoes[0].abertura, /minHeight: alturaControlo/);
  assert.match(botoes[0].abertura, /justifyContent: 'center'/);
});

test("todos os elementos tocáveis da app têm pelo menos 44 de altura (ou são cartões)", () => {
  let vistos = 0;
  const falta: string[] = [];
  for (const f of files(root)) {
    for (const t of tocaveis(f)) {
      vistos++;
      if (!alturaMinima.test(t.abertura) && !eCartao(t)) falta.push(`${relative(root, f)}: ${t.abertura.slice(0, 90).replace(/\s+/g, " ")}`);
    }
  }
  assert.ok(vistos >= 10, `só ${vistos} elementos tocáveis encontrados: o teste não está a ler os ecrãs`);
  assert.deepEqual(falta, []);
});

test("um cartão com uma só linha de texto não conta como exceção", () => {
  const umaLinha: Tocavel = { abertura: "<Pressable style={{ borderRadius: raio.cartao, padding: 14 }}>", textos: 1, codigo: "" };
  assert.equal(eCartao(umaLinha), false);
});

test("uma imagem a 100 % de altura está num elemento com altura própria, não mínima (miniaturas do carrossel esticadas, 30/12/2026)", () => {
  // Com minHeight, os 100 % são os do ecrã inteiro: a miniatura ia até ao fundo.
  const mal: string[] = [];
  for (const f of files(root)) {
    const sf = ts.createSourceFile(f, readFileSync(f, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const visitar = (n: ts.Node, pai: string) => {
      const abertura = ts.isJsxElement(n) ? n.openingElement.getText(sf) : pai;
      if (ts.isJsxSelfClosingElement(n) && n.tagName.getText(sf) === "Image" && /\bheight: '100%'/.test(n.getText(sf)) && !/\b(height|aspectRatio): /.test(pai)) mal.push(`${relative(root, f)}: ${pai.slice(0, 80)}`);
      ts.forEachChild(n, (c) => visitar(c, abertura));
    };
    visitar(sf, "");
  }
  assert.deepEqual(mal, []);
});
