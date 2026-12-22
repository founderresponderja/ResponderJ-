// RJ-13.3: o que vai para a Chrome Web Store. O comportamento é verificado por `npm run e2e:extensao`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const url = (f: string) => new URL(`../extension/${f}`, import.meta.url);
const ler = (f: string) => readFileSync(url(f), "utf8");
const m = JSON.parse(ler("manifest.json"));

test("a extensão só pede as permissões que o README justifica, e só o nosso site", () => {
  assert.deepEqual([...m.permissions].sort(), ["activeTab", "contextMenus", "scripting", "storage"]);
  assert.deepEqual(m.host_permissions, ["https://www.responderja.pt/*"]);
  for (const p of m.permissions) assert.match(ler("README.md"), new RegExp(`\`${p}\``));
});

test("limites da loja: descrição até 132 caracteres e ficheiros todos presentes", () => {
  assert.ok(m.description.length <= 132, `${m.description.length} caracteres`);
  const paginas = [...ler("popup.html").matchAll(/(?:src|href)="([^":]+)"/g)].map((x) => x[1]);
  for (const f of [...Object.values(m.icons) as string[], m.action.default_popup, m.background.service_worker, ...paginas]) assert.ok(existsSync(url(f)), f);
});

test("a geração é pedida no background.js: fechar a janela não a perde", () => {
  assert.match(ler("background.js"), /api\("\/generate"/);
  assert.doesNotMatch(ler("popup.js"), /"\/generate"/);
});
