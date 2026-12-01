// Páginas públicas no estilo do Responder Já (01/12/2026).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("Sobre e Blog usam o cabeçalho e o rodapé comuns, sem verdes fora da marca", () => {
  for (const f of ["components/AboutPage.tsx", "components/BlogPage.tsx"]) {
    const s = read(f);
    assert.match(s, /<PublicHeader /, f);
    assert.match(s, /<PublicFooter /, f);
    assert.doesNotMatch(s, /emerald|green-\d/, f);
  }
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
