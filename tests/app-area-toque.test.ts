// Áreas de toque da app: o Android pede pelo menos 48 dp e o iPhone 44 pt.
// «Usar outro email» (ecrã de entrada) tinha só o texto + 8 pt acima e abaixo (~34 pt).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const root = new URL("../mobile/src/", import.meta.url).pathname;
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? files(p) : p.endsWith(".tsx") ? [p] : []; });

// Do `<Pressable` até ao `>` que fecha a etiqueta de abertura (ignora `>` dentro de `=>`).
const aberturas = (src: string): string[] => {
  const out: string[] = [];
  let i = src.indexOf("<Pressable");
  while (i >= 0) {
    let j = i + 1, chaves = 0;
    for (; j < src.length; j++) {
      const c = src[j];
      if (c === "{") chaves++;
      else if (c === "}") chaves--;
      else if (c === ">" && chaves === 0) break;
    }
    out.push(src.slice(i, j + 1));
    i = src.indexOf("<Pressable", j);
  }
  return out;
};

const alturaMinima = /minHeight: (4[4-9]|[5-9]\d|alturaControlo)\b|\bheight: alturaControlo\b/;
// Cartões (raio.cartao, padding 14, duas ou mais linhas) já passam bem dos 48.
const cartao = /borderRadius: raio\.cartao[^}]*padding: 14/;

test("«Usar outro email» tem área de toque com a altura dos controlos (48)", () => {
  const src = readFileSync(join(root, "app/(auth)/sign-in.tsx"), "utf8");
  const i = src.indexOf("'Usar outro email'");
  assert.ok(i >= 0, "texto «Usar outro email» não encontrado");
  const pressable = aberturas(src.slice(0, i)).at(-1);
  assert.ok(pressable, "Pressable de «Usar outro email» não encontrado");
  assert.match(pressable, /minHeight: alturaControlo/);
  assert.match(pressable, /justifyContent: 'center'/);
});

test("todos os Pressable da app têm pelo menos 44 de altura (ou são cartões)", () => {
  const ecras = files(root);
  let vistos = 0;
  const falta: string[] = [];
  for (const f of ecras) {
    for (const p of aberturas(readFileSync(f, "utf8"))) {
      vistos++;
      if (!alturaMinima.test(p) && !cartao.test(p)) falta.push(`${relative(root, f)}: ${p.slice(0, 90).replace(/\s+/g, " ")}`);
    }
  }
  assert.ok(vistos >= 10, `só ${vistos} Pressable encontrados: o teste não está a ler os ecrãs`);
  assert.deepEqual(falta, []);
});
