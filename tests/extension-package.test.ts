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

test("RJ-A11Y.2: borda dos campos e contorno do teclado com pelo menos 3:1 (WCAG 1.4.11)", () => {
  const css = ler("popup.css");
  const cor = (nome: string) => css.match(new RegExp(`--${nome}: (#[0-9A-Fa-f]{6})`))![1];
  const lum = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const contraste = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  const borda = css.match(/input, textarea, select \{[^}]*border: 1px solid var\(--([a-z-]+)\)/)![1];
  const foco = css.match(/:focus-visible \{ outline: 3px solid var\(--([a-z-]+)\)/)![1];
  assert.ok(contraste(cor(borda), "#ffffff") >= 3 && contraste(cor(borda), cor("pedra")) >= 3, `borda: ${borda}`);
  assert.ok(contraste(cor(foco), cor("pedra")) >= 3, `contorno: ${foco}`);
});
