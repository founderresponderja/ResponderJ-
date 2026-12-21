// Páginas públicas no estilo do Responder Já (01/12/2026).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("páginas do rodapé (Termos, Privacidade, Cookies, Acessibilidade, Sobre, Blog) com o mesmo cabeçalho e fundo", () => {
  for (const f of ["TermsAndConditionsPage", "PrivacyPolicyPage", "CookieManagementPage", "AccessibilityStatementPage", "DeleteAccountInfoPage", "AboutPage", "BlogPage"]) {
    const s = read(`components/${f}.tsx`);
    assert.match(s, /<PageHero\b/, f);
    assert.match(s, /className=\{FOOTER_PAGE_BG\}/, f);
    assert.doesNotMatch(s, /emerald|green-\d|<header/, f);
    assert.ok((s.match(/<h1\b/g) || []).length === 0, `${f}: o único h1 é o do PageHero`);
  }
});

test("página inicial: Redes sociais e Livro de Reclamações em destaque; preços com os dois", () => {
  const l = read("components/LandingPage.tsx");
  assert.match(l, /title: "Elogios que viram posts"/);
  assert.match(l, /title: "Livro de Reclamações sem prazos falhados"/);
  assert.match(l, /<section id="livro-reclamacoes"/);
  assert.doesNotMatch(l, /Funcionalidades de SEO/);
  const p = read("shared/plans.ts");
  // RJ-13.7: nas listas dos três planos pagos; no Gratuito aparece como «não inclui».
  assert.equal((p.match(/bullets: \[[^\]]*"Livro de Reclamações"/g) || []).length, 3);
  assert.match(p, /excluded: \["Livro de Reclamações", "Redes sociais"\]/);
  assert.match(p, /"200 gerações para redes sociais\/mês"/);
});

test("Sobre: logótipo e textos da Amplia (iguais a ampliasolutions.pt)", () => {
  const s = read("components/AboutPage.tsx");
  assert.match(s, /\/brand\/amplia-symbol\.png/);
  assert.ok(existsSync(new URL("../public/brand/amplia-symbol.png", import.meta.url)));
  assert.match(s, /fundado por Luís Pedrosa/);
  assert.doesNotMatch(s, /Startup Portuguesa|desktop/);
});

test("«Identificação legal» abre os Termos na secção do prestador", () => {
  assert.match(read("components/TermsAndConditionsPage.tsx"), /<h2 id="identificacao"/);
  assert.match(read("components/PublicChrome.tsx"), /getElementById\('identificacao'\)/);
  assert.match(read("components/LandingPage.tsx"), /goToLegalId\(/);
});

test("Termos e Privacidade com estilo (plugin de tipografia) e página inicial sem verdes nem imagens externas", () => {
  assert.match(read("tailwind.config.cjs"), /require\('@tailwindcss\/typography'\)/);
  const landing = read("components/LandingPage.tsx");
  assert.doesNotMatch(landing, /bg-green-100|transparenttextures/);
});
