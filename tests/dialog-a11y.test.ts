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
  const files = ["ReportIssueModal", "Backoffice", "AgencyTeamManagement", "UpgradeModal", "ConsentGate", "AgencyClientsManager", "AutomationRules"];
  for (const f of files) {
    const src = readFileSync(new URL(`../components/${f}.tsx`, import.meta.url), "utf8");
    assert.match(src, /<DialogPanel\b/, `${f} sem DialogPanel`);
    assert.match(src, /labelledBy="dlg-/, `${f} sem título ligado`);
  }
  const consent = readFileSync(new URL("../components/ConsentGate.tsx", import.meta.url), "utf8");
  assert.ok(!/<DialogPanel[^>]*onClose/.test(consent), "os termos obrigatórios não fecham com Escape");
});
