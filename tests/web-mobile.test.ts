// Área de cliente no telemóvel e coerência de textos (01/12/2026).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("Caixa de entrada no telemóvel: lista OU avaliação escolhida, com «voltar»", () => {
  const s = read("components/Inbox.tsx");
  assert.match(s, /w-full md:w-80 flex-shrink-0 flex-col gap-3 \$\{selectedItem \? 'hidden md:flex' : 'flex'\}/);
  assert.match(s, /\$\{selectedItem \? 'block' : 'hidden md:block'\}/);
  assert.match(s, /onClick=\{\(\) => setSelectedReviewId\(null\)\}[\s\S]{0,120}md:hidden/);
  assert.doesNotMatch(s, /<div className="w-80 flex-shrink-0/);
});

test("Faturação mostra o mesmo plano e créditos que o Resumo", () => {
  const s = read("components/BillingPage.tsx");
  assert.match(s, /const sub = useSubscription\(\);/);
  assert.doesNotMatch(s, /tr\("Gratuito", "Free", "Gratuito"\)|maxUsers : '∞'|monthlyResponses \|\| 10/);
});

test("Plataformas: sem «chegam em breve» e títulos com maiúscula só no início", () => {
  const tr = read("utils/translations.ts");
  assert.doesNotMatch(tr, /chegam em breve|coming soon; until then|llegan pronto/);
  for (const bad of ["Informações Gerais", "Preferências de Resposta", "Faturação e Subscrição", "Copiar Texto", "Visão Geral"]) {
    assert.doesNotMatch(read("components/BusinessProfilePage.tsx") + tr, new RegExp(bad), bad);
  }
});
