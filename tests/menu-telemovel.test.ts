// RJ-A11Y.1 (maqueta aprovada a 16/12/2026): no telemóvel, o menu da área de cliente abria por cima da página
// sem botão para fechar, sem Escape, e o Tab e o leitor de ecrã continuavam na página por trás. Fechado,
// ficava fora do ecrã mas os botões continuavam a receber o foco. O comportamento no browser é verificado
// pelo `npm run a11y:axe` (teste_menu em scripts/a11y-check/run_axe.py).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("../components/MainApp.tsx", import.meta.url), "utf8");
const i = app.indexOf('id="menu-lateral"');
const aside = app.slice(i, app.indexOf(">", app.indexOf("className=", i)) + 1);

test("menu do telemóvel aberto é uma janela: role=dialog, aria-modal e foco preso (useDialogA11y)", () => {
  assert.match(app, /const menuRef = useDialogA11y<HTMLDivElement>\(fecharMenu, isMobileMenuOpen\);/);
  assert.match(aside, /ref=\{menuRef\}/);
  assert.match(aside, /isMobileMenuOpen \? \{ role: 'dialog', 'aria-modal': true, 'aria-label': tr\('Menu', 'Menu', 'Menú'\) \} : \{ role: 'complementary' \}/);
});

test("menu do telemóvel tem «Fechar o menu» (X) e fundo que fecha, só no telemóvel", () => {
  const fechar = app.match(/aria-label=\{tr\('Fechar o menu', 'Close the menu', 'Cerrar el menú'\)\}/g) || [];
  assert.equal(fechar.length, 2, "botão X e fundo");
  assert.match(app, /className="md:hidden fixed inset-0 z-\[45\] bg-slate-900\/50"\n\s*onClick=\{fecharMenu\}/);
});

test("no telemóvel a página tem um h1 visível (o do menu fica invisível)", () => {
  assert.match(app, /<Logo size=\{20\} \/><h1 className="font-bold">Responder Já<\/h1>/);
});

test("menu do telemóvel fechado não recebe o foco nem é lido (invisible abaixo de md)", () => {
  assert.match(aside, /'-translate-x-full max-md:invisible/);
  assert.match(aside, /md:translate-x-0/);
});

test("menu do telemóvel fecha ao passar a computador (md) e ao mudar de separador por «Ver planos» ou pela Sofia (revisão do #182)", () => {
  assert.match(app, /const mq = window\.matchMedia\('\(min-width: 768px\)'\);\n\s*if \(mq\.matches\) \{ fecharMenu\(\); return; \}/);
  assert.match(app, /mq\.addEventListener\('change', onChange\);/);
  assert.match(app, /setActiveTab\('pricing'\);\n\s*setIsMobileMenuOpen\(false\);/);
  assert.match(app, /if \(ok\) \{ setActiveTab\(d\.tab\); setIsMobileMenuOpen\(false\); \}/);
});

test("menu do telemóvel desliza ao fechar (visibilidade na transição só ao fechar; ao abrir fica logo visível para receber o foco)", () => {
  assert.match(aside, /isMobileMenuOpen \? 'translate-x-0 transition-transform' : '-translate-x-full max-md:invisible transition-\[transform,visibility\]'/);
});
