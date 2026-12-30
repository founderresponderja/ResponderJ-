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

test("o que fica no navegador, o que é enviado e o que «Desligar» apaga estão como a Política diz", () => {
  const popup = read("extension/popup.js");
  const background = read("extension/background.js");
  assert.match(background, /storage\.session\.set\(\{\s*pendingReview: \{ text: [\s\S]*?url: /, "botão direito: texto e endereço, só em memória");
  assert.match(popup, /storage\.local\.remove\(\["extensionKey", "establishmentId"\]\);\s*await forgetReview\(\);/);
  assert.match(popup, /storage\.session\.remove\("job"\)/);
  const guardados = [...(popup + background).matchAll(/storage\.local\.set\(\{ (\w+)/g)].map((m) => m[1]).sort();
  assert.deepEqual(guardados, ["establishmentId", "extensionKey"], "no disco só ficam a chave e o negócio");
  assert.match(page, /«Desligar esta chave», na extensão, apaga deste navegador a chave, o negócio escolhido e a última geração/);
  assert.match(page, /só a chave e a versão da extensão, para mostrar os créditos e os negócios da conta/);
});
