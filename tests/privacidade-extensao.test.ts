// Política de Privacidade 2026-12-22: extensão de Chrome (aprovada pelo Luís a 22/12/2026).
// O que a Política promete tem de continuar a ser verdade no código da extensão.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const page = read("components/PrivacyPolicyPage.tsx");

test("a Política fala da extensão: âmbito, dados, IA, prazos e declaração exigida pela Chrome Web Store", () => {
  assert.match(page, /na extensão Responder Já para o Google Chrome/);
  assert.equal((page.match(/<strong>Extensão para o Chrome:<\/strong>/g) || []).length, 2, "dados e prazos");
  assert.match(page, /<h2>14\. Extensão para o Google Chrome<\/h2>/);
  assert.match(page, /Política de Dados do Utilizador da Chrome Web Store, incluindo os requisitos de Utilização Limitada \(Limited Use\)/);
});

test("a extensão continua a pedir só o que a Política descreve", () => {
  const m = JSON.parse(read("extension/manifest.json"));
  assert.deepEqual([...m.permissions].sort(), ["activeTab", "contextMenus", "scripting", "storage"]);
  assert.deepEqual(m.host_permissions, ["https://www.responderja.pt/*"]);
  assert.equal(m.content_scripts, undefined, "não lê páginas em segundo plano");
});
