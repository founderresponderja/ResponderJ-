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

test("a verificação automática cobre o modo escuro e abre mesmo os ecrãs do menu", () => {
  const axe = read("scripts/a11y-check/run_axe.py");
  assert.match(axe, /\(1280, 900, True\)/);
  // Revisão do PR #155: o evento da Sofia ignora estes ecrãs; o script carrega no botão e confirma o ecrã ativo.
  assert.match(axe, /NAV = \['Reclamações', 'Pedir avaliações', 'Extensão de Chrome'\]/);
  assert.match(axe, /aria-current="page"/);
  assert.match(axe, /não abriu o ecrã/);
  assert.match(axe, /gaveta «Nova resposta manual»/);
  assert.match(axe, /Social «Perfil e contas»/);
});

// Revisão do PR #155.
test("a gaveta «Nova resposta manual» tem fundo e campos para o modo escuro, e trata o cliente por «você»", () => {
  const inbox = read("components/Inbox.tsx");
  assert.match(inbox, /'relative z-10 w-full mx-auto bg-white dark:bg-slate-900 shadow-2xl'/);
  assert.match(inbox, /bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-700 px-6 py-4/);
  assert.match(inbox, /w-full rounded-md border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm[^"]*dark:bg-slate-950 dark:text-white/);
  const tr = read("utils/translations.ts");
  assert.match(tr, /manualExternalHelp: "Deixe em branco se ainda não respondeu\./);
  assert.doesNotMatch(tr, /respondeste|"— escolhe —"/);
});

test("«Em breve» legível nos dois modos; ecrã de Reclamações não cai com um estado desconhecido", () => {
  assert.match(read("components/SocialProfilePanel.tsx"), /bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300/);
  assert.match(read("components/ComplaintsConnection.tsx"), /const badge = stateBadge\[info\.state\] \?\? stateBadge\.por_ligar;/);
  // Contraste do «Em breve» em modo claro: slate-600 sobre slate-200.
  assert.ok(ratio("#5A544C", "#E8E3DA") >= 4.5);
});

test("botões com contorno verde-petróleo: texto claro no modo escuro", () => {
  for (const f of ["components/ComplaintDetail.tsx", "components/ComplaintsConnection.tsx", "components/SocialPage.tsx"]) {
    const src = read(f);
    for (const m of src.matchAll(/className="([^"]*border-brand-600[^"]*text-brand-700[^"]*)"/g)) {
      if (!/bg-white|bg-brand-6/.test(m[1])) assert.match(m[1], /dark:text-brand-300/, `${f}: ${m[1].slice(0, 80)}`);
    }
  }
});

// Revisão do PR #156.
test("caixa «Falta 1 passo» escura no modo escuro; controlos nativos com cores escuras", () => {
  assert.match(read("components/ComplaintDetail.tsx"), /border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-900\/20 dark:text-amber-200 px-3 py-2 text-sm/);
  assert.match(read("index.css"), /\.dark \{\s*color-scheme: dark;/);
  assert.match(read("scripts/a11y-check/run_axe.py"), /Reclamações, detalhe/);
});
