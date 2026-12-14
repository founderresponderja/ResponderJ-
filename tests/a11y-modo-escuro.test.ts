// RJ-A11Y.1 · modo escuro (14/12/2026): o axe encontrou contraste insuficiente em 16 de 69 verificações,
// todas em modo escuro (texto secundário #6E675E sobre fundos escuros, 2,8 a 3,3:1; texto verde-petróleo escuro).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
const lum = (h: string) => { const [r, g, b] = hex(h); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test("modo escuro: texto secundário com contraste ≥ 4,5:1 em todos os fundos escuros da paleta", () => {
  const css = read("index.css");
  const m = css.match(/:where\(\.dark\) \.text-slate-500 \{\s*color: (#[0-9A-Fa-f]{6});/);
  assert.ok(m, "falta a regra do modo escuro para text-slate-500");
  for (const bg of ["#141312", "#1B1A1C", "#252322", "#2E2B28"]) assert.ok(ratio(m![1], bg) >= 4.5, `${m![1]} sobre ${bg}: ${ratio(m![1], bg).toFixed(2)}`);
});

test("a verificação automática cobre o modo escuro e os separadores novos", () => {
  const axe = read("scripts/a11y-check/run_axe.py");
  assert.match(axe, /\(1280, 900, True\)/);
  for (const tab of ["complaints", "review-requests", "extension"]) assert.ok(axe.includes(`'${tab}'`), tab);
});
