// Sinais de «vibe coding» eliminados a 1/12/2026: não voltam.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
// Área de cliente e site; o backoffice é só para operadores da Amplia.
const CUSTOMER = readdirSync(new URL("../components", import.meta.url))
  .filter((f) => f.endsWith(".tsx") && !f.startsWith("Backoffice"))
  .map((f) => `components/${f}`)
  .concat(["App.tsx", "utils/translations.ts"]);

test("sem console.log no site", () => {
  for (const f of CUSTOMER) assert.doesNotMatch(read(f), /console\.log\(/, f);
});

test("o cliente é tratado por você (sem «tu») em português e por usted em espanhol", () => {
  const tu = /\b(Faz upgrade|Podes|Tens \$\{|Escolhe uma|Seleciona uma|teu plano|tuas avaliações|teus clientes|Verifica siempre)\b/;
  for (const f of CUSTOMER) assert.doesNotMatch(read(f), tu, f);
});

test("sem slogans vazios nem promessas sem prova", () => {
  const all = CUSTOMER.map(read).join("\n") + read("index.html");
  for (const bad of [/Centro de comando/i, /command cent(er|re)/i, /Ecossistema Digital|Digital Ecosystem/, /Enterprise/, /nível bancário|Enterprise-grade/, /Líder em hospitalidade/, /Aumenta reservas diretas/, /\bOops\b/, /resposta perfeita/]) {
    assert.doesNotMatch(all, bad, String(bad));
  }
});

test("plataformas sem ligação direta não prometem «Em breve»", () => {
  assert.doesNotMatch(read("components/PlatformList.tsx"), /'Em breve', 'Coming soon'/);
});

test("sem o separador antigo «Gerar resposta», o histórico só do navegador nem números inventados no resumo", () => {
  const main = read("components/MainApp.tsx");
  assert.doesNotMatch(main, /'generate'|ReviewForm|AssistantTip|responderja_history_|processReplitPayment/);
  assert.doesNotMatch(main, /Saúde IA|"Optimal"/);
  assert.doesNotMatch(read("components/Dashboard.tsx"), /history/);
});

test("sem rotas com dados simulados (seguidores, envolvimento e métricas ao acaso) nem rotas de administração abertas a clientes", () => {
  const routes = read("server/routes.ts");
  assert.doesNotMatch(routes, /corporate-social|critical-systems|admin-social-media/);
  for (const f of ["server/routes/critical-systems.ts", "server/routes/corporate-social.ts", "server/routes/admin-social-media.ts", "server/services/business-metrics-service.ts"]) {
    assert.throws(() => read(f), f);
  }
});

test("Estatísticas: um erro a carregar mostra erro e «Tentar outra vez», não «Sem dados»", () => {
  const d = read("components/Dashboard.tsx");
  assert.match(d, /if \(!response\.ok\) throw/);
  assert.match(d, /state === 'error'[\s\S]{0,1500}Tentar outra vez/);
  assert.ok(d.indexOf("state === 'error'") < d.indexOf("Sem dados para mostrar"));
});
