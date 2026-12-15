// RJ-A11Y.1: o Tab dentro de uma janela modal dá a volta e não sai para a página de trás.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { nextFocusIndex } from "../hooks/useDialogA11y.ts";

test("Tab no último elemento volta ao primeiro; Shift+Tab no primeiro vai para o último", () => {
  assert.equal(nextFocusIndex(3, 2, false), 0);
  assert.equal(nextFocusIndex(3, 0, true), 2);
  assert.equal(nextFocusIndex(3, 1, false), null, "no meio, o navegador trata");
  assert.equal(nextFocusIndex(3, -1, false), 0, "foco fora da janela volta para dentro");
  assert.equal(nextFocusIndex(0, -1, false), null);
});

test("as janelas modais usam o painel acessível (papel de diálogo, título, Escape)", () => {
  const files = ["ReportIssueModal", "Backoffice", "AgencyTeamManagement", "UpgradeModal", "ConsentGate", "AgencyClientsManager"];
  for (const f of files) {
    const src = readFileSync(new URL(`../components/${f}.tsx`, import.meta.url), "utf8");
    assert.match(src, /<DialogPanel\b/, `${f} sem DialogPanel`);
    assert.match(src, /labelledBy="dlg-/, `${f} sem título ligado`);
  }
  const consent = readFileSync(new URL("../components/ConsentGate.tsx", import.meta.url), "utf8");
  assert.ok(!/<DialogPanel[^>]*onClose/.test(consent), "os termos obrigatórios não fecham com Escape");
});

// Revisão do #171: duas janelas abertas ao mesmo tempo (ex.: ConsentGate por cima da janela de fim de teste).
import { estaTapada, janelaParaFocar, podeVoltarA } from "../hooks/useDialogA11y.ts";

const caixa = (dentro: Set<any>, r = { left: 0, top: 0, width: 300, height: 200 }) => ({
  contains: (n: any) => dentro.has(n),
  getBoundingClientRect: () => r,
});

test("estaTapada: só outra janela aberta no centro conta; a própria janela, nada ou outro elemento (Sofia) não", () => {
  const botao = {}, daOutraJanela = {}, daSofia = {};
  const j = caixa(new Set([botao]));
  const outra = caixa(new Set([daOutraJanela]));
  assert.equal(estaTapada(j, (x, y) => (x === 150 && y === 100 ? daOutraJanela : null), [outra, j]), true);
  assert.equal(estaTapada(j, () => botao, [outra, j]), false);
  assert.equal(estaTapada(j, () => null, [outra, j]), false);
  // A janela da Sofia (não é uma janela modal) por cima do centro: a janela fica com o foco (revisão do #171).
  assert.equal(estaTapada(j, () => daSofia, [outra, j]), false);
  assert.equal(estaTapada(j, () => daSofia, [j]), false);
  // Sem tamanho (ainda não desenhada ou escondida): comportamento de sempre, fica com o foco.
  assert.equal(estaTapada(caixa(new Set(), { left: 0, top: 0, width: 0, height: 0 }), () => daOutraJanela, [outra]), false);
});

test("janelaParaFocar: a última janela que ficou aberta, se o foco não estiver já numa", () => {
  const fora = {}, dentro = {};
  const a = caixa(new Set()), b = caixa(new Set([dentro]));
  assert.equal(janelaParaFocar([a, b], fora), b);
  assert.equal(janelaParaFocar([a, b], dentro), null);
  assert.equal(janelaParaFocar([], fora), null);
});

test("podeVoltarA: sem outras janelas volta ao elemento anterior; com outras, só se estiver dentro de uma", () => {
  const botaoDaJanelaDeBaixo = {}, botaoDaPagina = {};
  const deBaixo = caixa(new Set([botaoDaJanelaDeBaixo]));
  assert.equal(podeVoltarA(botaoDaPagina, true, []), true);
  assert.equal(podeVoltarA(botaoDaPagina, false, []), false);
  // Janela de confirmação aberta de dentro de outra: volta ao botão que a abriu.
  assert.equal(podeVoltarA(botaoDaJanelaDeBaixo, true, [deBaixo]), true);
  // ConsentGate fecha com a janela de fim de teste aberta: não volta à página por trás.
  assert.equal(podeVoltarA(botaoDaPagina, true, [deBaixo]), false);
});

test("gaveta «Nova resposta manual» (Caixa de entrada) usa o DialogPanel: Tab preso, Escape fecha, foco devolvido", () => {
  const src = readFileSync(new URL("../components/Inbox.tsx", import.meta.url), "utf8");
  const i = src.indexOf("=== Drawer: Nova resposta manual ===");
  assert.ok(i >= 0, "gaveta não encontrada");
  const gaveta = src.slice(i, src.indexOf("</DialogPanel>", i) + 1 || i + 4000);
  assert.match(gaveta, /<DialogPanel\s+onClose=\{fecharGavetaManual\}\s+labelledBy="manual-drawer-title"/);
  assert.match(gaveta, /<h2 id="manual-drawer-title"/);
  // Um só papel de diálogo (o do DialogPanel), não também no invólucro.
  assert.doesNotMatch(gaveta, /role="dialog"/);
  assert.doesNotMatch(gaveta, /aria-modal=/);
});

test("gaveta «Nova resposta manual»: não fecha durante o envio e abre sem o erro antigo (revisão do #172)", () => {
  const src = readFileSync(new URL("../components/Inbox.tsx", import.meta.url), "utf8");
  // Fechos pedidos pela pessoa passam pela guarda; o fecho depois do envio bem-sucedido não.
  assert.match(src, /const fecharGavetaManual = useCallback\(\(\) => \{\n\s+if \(isSubmittingManual\) return;\n\s+closeManualDrawer\(\);/);
  const i = src.indexOf("=== Drawer: Nova resposta manual ===");
  const cabecalho = src.slice(i, src.indexOf("<form", i));
  assert.equal((cabecalho.match(/fecharGavetaManual/g) || []).length, 3, "fundo, DialogPanel (Escape) e X");
  assert.doesNotMatch(cabecalho, /closeManualDrawer/);
  assert.match(src, /onClick=\{\(\) => \{ setManualError\(null\); setIsManualOpen\(true\); \}\}/);
});

test("janelaDeCima: a última aberta que não está tapada (foco perdido vai para ela)", async () => {
  const { janelaDeCima } = await import("../hooks/useDialogA11y.ts");
  const deCimaEl = {}, deBaixoEl = {};
  const deCima = caixa(new Set([deCimaEl]));
  const deBaixo = caixa(new Set([deBaixoEl]));
  // Ordem de abertura: de cima primeiro (ConsentGate), de baixo depois (fim de teste). O centro mostra a de cima.
  assert.equal(janelaDeCima([deCima, deBaixo], () => deCimaEl), deCima);
  // Ordem normal: a última aberta está à vista.
  assert.equal(janelaDeCima([deBaixo, deCima], () => deCimaEl), deCima);
  assert.equal(janelaDeCima([], () => null), null);
});

test("useDialogA11y: com o foco fora de todas as janelas, Tab e Escape vão para a janela de cima", () => {
  const src = readFileSync(new URL("../hooks/useDialogA11y.ts", import.meta.url), "utf8");
  assert.match(src, /document\.addEventListener\('keydown', onKeyFora, true\);/);
  assert.match(src, /document\.removeEventListener\('keydown', onKeyFora, true\);/);
  assert.match(src, /if \(vivas\.some\(\(j\) => j\.contains\(ativo\)\)\) return;/);
});

test("focoPerdido: só o body ou um elemento que saiu da página; um campo fora das janelas (Sofia) não (revisão do #175)", async () => {
  const { focoPerdido } = await import("../hooks/useDialogA11y.ts");
  const body = {}, campoDaSofia = {};
  assert.equal(focoPerdido(body, body, true), true);
  assert.equal(focoPerdido(null, body, false), true);
  assert.equal(focoPerdido(campoDaSofia, body, false), true, "elemento que já não está na página");
  assert.equal(focoPerdido(campoDaSofia, body, true), false, "o Escape e o Tab da Sofia não vão para a janela de baixo");
  const src = readFileSync(new URL("../hooks/useDialogA11y.ts", import.meta.url), "utf8");
  assert.match(src, /if \(!focoPerdido\(ativo, document\.body, !!ativo && document\.contains\(ativo\)\)\) return;/);
});

test("gaveta manual: sem ouvinte de Escape em window (o DialogPanel trata disso)", () => {
  const src = readFileSync(new URL("../components/Inbox.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(src, /if \(ev\.key === 'Escape'\) fecharGavetaManual\(\);/);
});
