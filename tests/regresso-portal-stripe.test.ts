// Regresso do portal do cliente do Stripe (/?portal=return): abre «Planos e Faturação» com um
// aviso e tira o parâmetro do endereço. Maqueta aprovada pelo Luís a 15/12/2026.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readPortalReturn } from "../utils/portal-return.ts";

const src = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("readPortalReturn", () => {
  test("reconhece o regresso e limpa o endereço", () => {
    assert.deepEqual(readPortalReturn("?portal=return"), { returned: true, cleanSearch: "" });
  });
  test("mantém os outros parâmetros", () => {
    assert.deepEqual(readPortalReturn("?portal=return&tab=x"), { returned: true, cleanSearch: "?tab=x" });
  });
  test("sem o parâmetro não faz nada", () => {
    assert.equal(readPortalReturn("").returned, false);
    assert.equal(readPortalReturn("?portal=outro").returned, false);
    assert.equal(readPortalReturn("?checkout=success").returned, false);
  });
});

describe("ligação entre o servidor e a app", () => {
  test("o servidor manda voltar para /?portal=return", () => {
    assert.match(src("server/routes/billing.ts"), /return_url: `\$\{baseUrl\}\/\?portal=return`/);
  });

  const main = src("components/MainApp.tsx");
  test("a app abre «Planos e Faturação» e passa o aviso", () => {
    assert.match(main, /readPortalReturn\(window\.location\.search\)/);
    assert.match(main, /window\.history\.replaceState\(/);
    assert.match(main, /setActiveTab\('pricing'\);\s*setReturnedFromPortal\(true\)/);
    assert.match(main, /<BillingPage[^>]*returnedFromPortal=\{returnedFromPortal\}/);
  });
  test("membros de equipa (sem faturação) não recebem o aviso", () => {
    assert.match(main, /if \(!canSeeBilling\) return;\s*setActiveTab\('pricing'\)/);
  });

  const billing = src("components/BillingPage.tsx");
  test("o aviso existe em PT/EN/ES e é anunciado pelo leitor de ecrã", () => {
    assert.match(billing, /\{returnedFromPortal && \(\s*<div role="status"/);
    for (const s of ["Voltou da gestão da subscrição", "You're back from managing your subscription", "Ha vuelto de la gestión de la suscripción"]) {
      assert.ok(billing.includes(s), s);
    }
    assert.match(billing, /aria-label=\{tr\('Fechar o aviso'/);
  });
  test("o aviso não promete que a alteração ficou guardada", () => {
    assert.doesNotMatch(billing, /ficou guardad|foi guardad|was saved|se ha guardado/i);
  });
  test("«Atualizar» não tira a página do ecrã e mantém o foco", () => {
    assert.match(billing, /fetchBillingInfo\(\{ silent: true \}\)/);
    assert.match(billing, /if \(!silent\) setLoading\(true\)/);
    assert.match(billing, /aria-disabled=\{refreshing\}/);
    assert.doesNotMatch(billing, /onClick=\{refreshAfterPortal\}[^>]*\sdisabled=/);
  });
  test("um erro antigo sai quando os dados são lidos de novo", () => {
    const start = billing.indexOf("const fetchBillingInfo = async");
    assert.ok(start > 0);
    assert.match(billing.slice(start, start + 200), /=> \{\s*try \{\s*setError\(null\);/);
  });
  test("o aviso deixa de aparecer ao sair de «Planos e Faturação»", () => {
    // Só ao sair: apagar sempre que activeTab !== 'pricing' apagava-o no primeiro render.
    assert.match(main, /if \(prevTabRef\.current === 'pricing' && activeTab !== 'pricing'\) setReturnedFromPortal\(false\)/);
    assert.doesNotMatch(main, /if \(activeTab !== 'pricing'\) setReturnedFromPortal\(false\)/);
  });
  test("useSubscription vem antes do «if (loading) return»", () => {
    const hook = billing.indexOf("const sub = useSubscription()");
    const early = billing.indexOf("if (loading) {");
    assert.ok(hook > 0 && early > 0 && hook < early);
  });
});
