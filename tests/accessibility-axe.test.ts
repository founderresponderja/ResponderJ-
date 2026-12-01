// Correções da verificação com o axe (1/12/2026). O axe completo corre com `npm run a11y:axe`
// (precisa do Chromium); aqui ficam as causas, verificadas no código, para não voltarem.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("texto secundário com contraste suficiente: sem «text-slate-400» em fundo claro", () => {
  const bad: string[] = [];
  for (const f of readdirSync(new URL("../components", import.meta.url)).filter((x) => x.endsWith(".tsx"))) {
    const lines = read(`components/${f}`).split("\n");
    lines.forEach((l, i) => {
      if (!/(^|[" '`{])text-slate-400\b/.test(l)) return;
      const context = lines.slice(Math.max(0, i - 15), i + 1).join("\n");
      if (/bg-slate-9(00|50)\b(?!\/)/.test(context)) return; // rodapés escuros: 400 tem contraste
      bad.push(`${f}:${i + 1}`);
    });
  }
  assert.deepEqual(bad, [], "pedra-400 (#A39B8F) tem 2,7:1 em branco; usar text-slate-500 ou mais escuro");
});

test("botões verdes com texto branco: emerald/green 700 (o 600 tem 3,8:1)", () => {
  for (const f of readdirSync(new URL("../components", import.meta.url)).filter((x) => x.endsWith(".tsx"))) {
    for (const l of read(`components/${f}`).split("\n")) {
      if (l.includes("text-white")) assert.doesNotMatch(l, /(?<![:\w-])bg-(emerald|green)-600(?![/\d])/, f);
    }
  }
});

test("cada página tem uma região principal e um título de nível 1", () => {
  const app = read("App.tsx");
  assert.match(app, /const ViewWrapper = ownMain \? 'div' : 'main';/);
  assert.match(app, /<ViewWrapper id="conteudo"/);
  assert.match(read("components/LoginPage.tsx"), /<h1 /);
  assert.match(read("components/RegisterPage.tsx"), /<h1 /);
  assert.match(app, /path === '\/pricing'\) \{[\s\S]{0,200}setCurrentView\('landing'\);[\s\S]{0,60}scrollToWhenReady\('pricing'\)/, "/pricing abria uma página vazia");
});

test("controlos com nome: interruptores de cookies, filtros e formulário da Caixa de entrada", () => {
  const cookies = read("components/CookieManagementPage.tsx");
  assert.equal((cookies.match(/<Switch[^>]*aria-labelledby="ck-/g) || []).length, 4);
  const inbox = read("components/Inbox.tsx");
  assert.equal((inbox.match(/<select\n\s+aria-label=\{pick\(lang,/g) || []).length, 3);
  assert.ok(!/<label className="block text-sm font-medium text-slate-700 mb-1">/.test(inbox), "rótulos do formulário manual ligados ao campo");
  assert.match(read("components/ReviewRequestsPage.tsx"), /aria-label=\{t\('Mensagem para o cliente'/);
});

test("a Sofia é uma IA: símbolo da marca em vez da fotografia de uma pessoa real de um banco de imagens", () => {
  const sofia = read("components/SofiaChat.tsx");
  assert.doesNotMatch(sofia, /unsplash|AvatarImage/);
  assert.match(sofia, /ariaOpen: 'Ajuda IA: abrir a conversa com a Sofia'/, "o nome acessível começa pelo texto visível");
});

test("sem promessas sem prova na página de entrada", () => {
  assert.doesNotMatch(read("components/LoginPage.tsx") + read("utils/translations.ts"), /AES-256|nível bancário|Enterprise-grade security/);
});
