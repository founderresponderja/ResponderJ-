// Ecrã de erro do site (maqueta aprovada a 28/12/2026). O comportamento é testado no navegador: scripts/e2e/run_e2e.py, fluxo_ecra_de_erro.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("o site inteiro e a página pública de avaliações estão dentro do ecrã de erro", () => {
  const s = read("index.tsx");
  assert.match(s, /<SiteErrorBoundary>\s*<LocalizedClerkProvider/);
  assert.match(s, /<SiteErrorBoundary>\s*<React\.Suspense fallback=\{null\}>\s*<PublicReviewPage/);
});

test("na área de cliente, o ecrã de erro fica dentro da página: o menu continua, e outro negócio volta a tentar", () => {
  const s = read("components/MainApp.tsx");
  assert.match(s, /<div key=\{activeTab\}[^>]*>\s*<ErrorBoundary resetKey=\{selectedClientId\}/);
  assert.ok(s.indexOf("<ErrorBoundary") > s.indexOf("<main"));
});

test("o ecrã do site inteiro não depende do App: nem da língua do contexto nem do Clerk", () => {
  const s = read("components/ErrorScreen.tsx");
  const site = s.slice(s.indexOf("export function SiteErrorScreen"));
  assert.doesNotMatch(site, /useT\(|useLang|useAuth|useUser/);
});
