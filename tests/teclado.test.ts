// RJ-A11Y.1: setas nos separadores e nos grupos de opções, foco que não se perde e textos para o leitor de ecrã.
// O comportamento no browser é verificado por `npm run a11y:axe` (teste_setas, teste_foco e teste_chave).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { indiceComSetas } from "../utils/teclado.ts";

const ler = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const ecras = [...readdirSync(new URL("../components", import.meta.url)).filter((f) => f.endsWith(".tsx")).map((f) => `components/${f}`), "components/ui/Tabs.tsx"];

test("setas andam no grupo e dão a volta; Home e End vão às pontas; outras teclas não mexem", () => {
  assert.equal(indiceComSetas("ArrowRight", 0, 3), 1);
  assert.equal(indiceComSetas("ArrowRight", 2, 3), 0);
  assert.equal(indiceComSetas("ArrowLeft", 0, 3), 2);
  assert.equal(indiceComSetas("ArrowLeft", -1, 3), 2);
  assert.equal(indiceComSetas("Home", 2, 3), 0);
  assert.equal(indiceComSetas("End", 0, 3), 2);
  assert.equal(indiceComSetas("Enter", 0, 3), null);
  assert.equal(indiceComSetas("ArrowRight", 0, 0), null);
});

test("todos os separadores e opções (role=tab e role=radio) têm setas e um só ponto de entrada com o Tab", () => {
  let vistos = 0;
  for (const f of ecras) {
    for (const m of ler(f).matchAll(/<button\b(?:(?!<button\b)[\s\S])*?role="(?:tab|radio)"[\s\S]*?className=/g)) {
      vistos++;
      assert.match(m[0], /onKeyDown=\{setasNoGrupo\}/, `${f}: falta onKeyDown={setasNoGrupo}`);
      assert.match(m[0], /tabIndex=\{[^}]+\? 0 : -1\}/, `${f}: falta o tabIndex do grupo`);
    }
  }
  assert.ok(vistos >= 8, `só encontrei ${vistos}`);
});

test("os botões dos planos dizem de que plano são", () => {
  assert.match(ler("components/PricingPage.tsx"), /aria-label=\{isLoading \? undefined : `\$\{t\('Selecionar plano'[^`]*\} \$\{plan\.title\}`\}/);
  assert.match(ler("components/PricingSection.tsx"), /aria-label=\{`\$\{currentPlanId === plan\.id \? t\.cta\.current : t\.cta\.choose\}: /);
});

test("erros da caixa de entrada e dos planos são anunciados (role=alert)", () => {
  assert.match(ler("components/Inbox.tsx"), /manualError && \(\n\s*<div role="alert"/);
  assert.match(ler("components/PricingPage.tsx"), /<p role="alert"/);
});

test("o contador de caracteres do Social não fala a cada tecla: só ao passar do limite", () => {
  const s = ler("components/SocialPage.tsx");
  const i = s.indexOf("encurte antes de publicar");
  assert.doesNotMatch(s.slice(i - 250, i), /aria-live/);
  assert.match(s, /<p role="status" className="sr-only">\{over \?/);
});
