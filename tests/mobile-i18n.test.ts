// App móvel: textos na língua do telemóvel (PT/EN/ES) e «Olá, nome» na Caixa de entrada (pedido de 30/11/2026).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { definirLingua, linguaDe, nomeSaudacao, t } from "../mobile/src/lib/i18n-core.ts";
import { estrelas, rotuloEstado } from "../mobile/src/lib/inbox.ts";

test("língua do telemóvel", () => {
  assert.equal(linguaDe(["pt-PT"]), "pt");
  assert.equal(linguaDe(["pt-BR"]), "pt");
  assert.equal(linguaDe(["en-GB", "pt-PT"]), "en");
  assert.equal(linguaDe(["es-ES"]), "es");
  assert.equal(linguaDe(["fr-FR", "es-ES"]), "es");
  assert.equal(linguaDe(["de-DE"]), "en");
  assert.equal(linguaDe([]), "pt");
  assert.equal(linguaDe(null), "pt");
});

test("textos da caixa mudam com a língua", () => {
  try {
    definirLingua("en");
    assert.equal(t("Olá", "Hello", "Hola"), "Hello");
    assert.equal(rotuloEstado("publicada"), "Replied");
    assert.equal(estrelas(4).falado, "4 out of 5 stars");
    definirLingua("es");
    assert.equal(rotuloEstado("por-responder"), "Por responder");
    assert.equal(estrelas(0).falado, "sin valoración");
  } finally {
    definirLingua("pt");
  }
  assert.equal(rotuloEstado("rascunho"), "Resposta por aprovar");
});

test("«Olá, nome» igual ao site", () => {
  assert.equal(nomeSaudacao("Luís", "Luís Pedrosa", "x@y.pt"), "Luís");
  assert.equal(nomeSaudacao(null, "Ana Silva", null), "Ana");
  assert.equal(nomeSaudacao(null, null, "joao.santos@gmail.com"), "Joao santos");
  assert.equal(nomeSaudacao(null, null, null), "");
});

test("Caixa de entrada mostra «Olá, nome»", () => {
  const src = readFileSync(new URL("../mobile/src/app/(app)/index.tsx", import.meta.url), "utf8");
  assert.match(src, /saudacao=\{nome \? t\(`Olá, \$\{nome\}`/);
});

// Procura texto visível em português fora de t(...) nos ecrãs da app.
const PT = /[ãõçáéíóúâêô]|\b(não|uma|você|para|com|seu|sua|está|são|de|da|do|os|as)\b/i;
function ecras(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? ecras(p) : p.endsWith(".tsx") ? [p] : [];
  });
}
test("ecrãs da app sem texto só em português", () => {
  const raiz = new URL("../mobile/src/", import.meta.url).pathname;
  const falhas: string[] = [];
  for (const f of ecras(raiz)) {
    let s = readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/\{\/\*[\s\S]*?\*\/\}/g, "");
    s = s.replace(/\bt\((?:[^()]|\([^()]*\))*\)/g, "T()");
    for (const m of s.matchAll(/>([^<>{}]*[A-Za-zÀ-ú][^<>{}]*)</g)) {
      const x = m[1].replace(/\s+/g, " ").trim();
      if (x && PT.test(x) && !/EXPO_PUBLIC|^Responder Já$/.test(x)) falhas.push(`${f}: ${x}`);
    }
    for (const m of s.matchAll(/(?:titulo|rotulo|subtitulo|detalhe|placeholder|accessibilityLabel|accessibilityHint)="([^"]+)"/g)) {
      if (PT.test(m[1])) falhas.push(`${f}: ${m[1]}`);
    }
    for (const m of s.matchAll(/(?:setErro|setErroNotif|anunciar|falhou\([^,]+,|Alert\.alert)\(?\s*'([^']+)'/g)) {
      if (PT.test(m[1])) falhas.push(`${f}: ${m[1]}`);
    }
  }
  assert.deepEqual(falhas, []);
});
