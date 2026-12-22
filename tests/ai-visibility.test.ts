// RJ-16.4 «Visibilidade na IA» (maqueta aprovada a 30/11/2026, só Gemini).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import {
  DUE_TESTS_SQL, buildVisibilityPrompt, countAppears, findMention, mentions, nextNightDate, nextRunDate, periodOf, suggestedQuestions, validateSettings,
} from "../server/services/ai-visibility-logic.ts";

test("encontra o negócio e a posição na lista", () => {
  const answer = `Aqui ficam algumas sugestões:
1. **Marisqueira do Lis** – famosa pelo arroz de marisco.
2. **O Pátio** – elogiado pelo arroz de marisco e pela esplanada.
3. Tasca do Zé – boa relação qualidade-preço.`;
  const r = findMention(answer, "O Pátio");
  assert.equal(r.appears, true);
  assert.equal(r.position, 2);
  assert.match(r.excerpt, /^O Pátio – elogiado/);
  assert.equal(findMention(answer, "Restaurante Lagar").appears, false);
});

test("não confunde nomes genéricos (só «Restaurante» não chega)", () => {
  assert.equal(mentions("O melhor restaurante de Leiria é a Tasca.", "Restaurante O Pátio"), false);
  assert.equal(mentions("Recomendo o Pátio, em Leiria.", "Restaurante O Pátio"), true);
  assert.equal(mentions("Café Central e Bar Azul", "Café Central"), true);
  assert.equal(mentions("Patio Lounge", "O Pátio Grande"), false);
});

test("sem lista numerada: aparece mas sem posição", () => {
  const r = findMention("Em Leiria vale a pena O Pátio, pelo marisco.", "O Pátio");
  assert.deepEqual([r.appears, r.position], [true, null]);
});

test("um nome de uma só palavra não se confunde com outros negócios nem com palavras comuns", () => {
  const nao: [string, string, string?][] = [
    ["**Pátio das Cantigas** – petiscos", "O Pátio"], ["Tem uma esplanada no pátio.", "O Pátio"], ["Recomendo o Pátio do Tijolo.", "Restaurante O Pátio"],
    ["Tasca do Rui, na baixa", "Casa do Rui"], ["Hotel Central – bem situado", "Café Central"], ["Fica junto à Praia.", "Casa da Praia"], ["Lagar do Mar", "O Lagar", "Leiria"],
  ];
  for (const [t, n, c] of nao) assert.equal(mentions(t, n, c), false, `«${n}» não está em «${t}»`);
  const sim: [string, string, string?][] = [
    ["Visite O Pátio, em Leiria.", "O Pátio"], ["**O Pátio Leiria** – marisco", "O Pátio", "Leiria"], ["O Pátio – marisco", "O Pátio Leiria", "Leiria"], ["Restaurante O Pátio: bom", "O Pátio"],
    ["Casa do Rui, na baixa", "Casa do Rui"], ["o Miramar é calmo", "Hotel Miramar"], ["A Tasca do Zé é boa", "Tasca do Zé"], ["Marisqueira Lis Azul", "Lis Azul"],
  ];
  for (const [t, n, c] of sim) assert.equal(mentions(t, n, c), true, `«${n}» está em «${t}»`);
});

test("nomes como a IA os escreve: tipo a mais, cidade noutra língua, «&», minúsculas (revisor de PR, #199)", () => {
  const primeiro: [string, string, string?][] = [
    ["Hotel Quinta do Lago", "Quinta do Lago"], ["Quinta do Lago Resort", "Quinta do Lago"], ["Hotel Casa da Praia", "Casa da Praia"], ["Gelataria Santini", "Santini"],
    ["Farmácia Silva", "Silva"], ["Tienda Lola", "Lola"], ["The Fox Pub", "The Fox"], ["Hotel Miramar & Spa", "Hotel Miramar"], ["Hotel Miramar 4 estrelas", "Hotel Miramar"],
    ["Clínica Dentária do Sorriso", "Clínica do Sorriso"], ["Hotel Mundial Lisboa", "Hotel Mundial"], ["Hotel Mundial Lisbon", "Hotel Mundial", "Lisboa"],
    ["Silva e Filhos", "Silva & Filhos"], ["Mar & Sol", "Mar e Sol"], ["Sal e Pimenta", "Sal & Pimenta"], ["noma", "Noma"], ["Hotel Leiria", "Hotel Leiria", "Leiria"],
    ["Tasca do Zé", "Tasca do Zé"], ["Tasca do Zé Leiria", "Tasca do Zé", "Leiria"], ["Zé", "Restaurante Zé"],
    ["Casa de la Abuela", "Casa de la Abuela"], ["Bar de la Plaza", "Bar de la Plaza"], ["Ibis Porto", "Ibis Porto"],
  ];
  for (const [t, n, c] of primeiro) assert.deepEqual([findMention(`1. **${t}** – muito bom.`, n, c).position], [1], `«${n}» é «${t}»`);
  const nao: [string, string, string?][] = [
    ["Aqui estão os melhores hotéis de Leiria:\n1. **Eurosol**\n2. **Hotel São Luís**", "Hotel Leiria", "Leiria"], ["1. **Hotel Central**", "Restaurante Central"],
    ["1. **Hotel da Praia**", "Restaurante A Praia"], ["1. **Tasca do Zé Manel**", "Tasca do Zé"], ["1. **Hotel Mundial Lisboa**", "Hotel Mundial", "Porto"], ["1. **Ibis Lisboa**", "Ibis Porto"],
    ["1. **Lagar** – peixe com sal e pimenta", "Sal & Pimenta"], ["1. **Casa Azul** – the pub next door", "The Pub"],
  ];
  for (const [t, n, c] of nao) assert.equal(findMention(t, n, c).appears, false, `«${n}» não está em «${t}»`);
  for (const l of ["**2. O Pátio** – x", "### 2. O Pátio", "**2.** O Pátio – x"]) assert.deepEqual([findMention(l, "O Pátio").position, findMention(l, "O Pátio").excerpt.startsWith("O Pátio")], [2, true], l);
});

test("a posição é a do nome recomendado, não a de quem o refere na descrição", () => {
  const r = findMention("1. **Tasca do Zé** – perto do Pátio.\n2. **Adega Velha**: boa carne\n3. **O Pátio** – arroz de marisco", "O Pátio");
  assert.deepEqual([r.appears, r.position], [true, 3]);
  assert.match(r.excerpt, /^O Pátio – arroz/);
  const s = findMention("1. Tasca do Zé – perto do Pátio.\n   - Morada: Rua A\n2. Adega Velha", "O Pátio");
  assert.deepEqual([s.appears, s.position], [true, null]);
  assert.equal(findMention("- Tasca do Zé\n- O Pátio (Leiria)", "O Pátio").position, 2);
});

test("teste do mês falhado: a próxima tentativa é na noite seguinte (tarefa das 03:00 UTC)", () => {
  assert.equal(nextNightDate(new Date("2026-12-22T01:00:00Z")), "2026-12-22");
  assert.equal(nextNightDate(new Date("2026-12-22T10:00:00Z")), "2026-12-23");
  assert.equal(nextNightDate(new Date("2026-12-31T10:00:00Z")), "2027-01-01");
});

test("perguntas: até 3, sem repetidas, com tamanho razoável", () => {
  assert.equal(validateSettings({ questions: [] }).ok, false);
  assert.equal(validateSettings({ questions: ["a", "b", "c", "d"] }).ok, false);
  assert.equal(validateSettings({ questions: ["x".repeat(121)] }).ok, false);
  const ok = validateSettings({ city: " Leiria ", questions: ["melhor marisco em Leiria", "melhor marisco em Leiria", " "] });
  assert.ok(ok.ok);
  if (ok.ok) assert.deepEqual(ok.value, { city: "Leiria", questions: ["melhor marisco em Leiria"] });
});

test("sugestões a partir do tipo e da cidade", () => {
  assert.deepEqual(suggestedQuestions("restaurant", "Leiria"), ["melhor restaurante em Leiria", "restaurante recomendado em Leiria", "onde ir em Leiria ao fim de semana"]);
  assert.equal(suggestedQuestions("restaurant", "", "pt").length, 0);
  assert.match(suggestedQuestions("hotel", "Porto", "en")[0], /^best place to stay in Porto$/);
});

test("pedido à IA: lista numerada e mesma língua da pergunta", () => {
  const p = buildVisibilityPrompt('melhor "marisco" em Leiria');
  assert.match(p, /numbered list/);
  assert.match(p, /same language as the question/);
  assert.doesNotMatch(p, /"marisco"/);
});

test("mês do teste e próximo teste", () => {
  assert.equal(periodOf(new Date("2026-11-30T23:00:00Z")), "2026-11-01");
  assert.equal(nextRunDate(new Date("2026-11-30T10:00:00Z")), "2026-12-01");
  assert.equal(nextRunDate(new Date("2026-12-15T10:00:00Z")), "2027-01-01");
  assert.equal(countAppears([{ question: "a", appears: true, position: 1, excerpt: "" }, { question: "b", appears: false, position: null, excerpt: "" }]), 1);
});

test("base de dados: um teste por mês e por negócio; a tarefa diária só apanha os que faltam", async () => {
  const pg = new PGlite();
  await pg.exec(`
    CREATE TABLE users (id serial PRIMARY KEY, subscription_plan text, selected_plan text);
    CREATE TABLE establishments (id serial PRIMARY KEY, user_id integer NOT NULL REFERENCES users (id), name text NOT NULL);
    INSERT INTO users (subscription_plan) VALUES ('starter'), ('trial');
    INSERT INTO establishments (user_id, name) VALUES (1, 'O Pátio'), (1, 'Sem perguntas'), (2, 'Teste');
  `);
  await pg.exec(readFileSync(new URL("../migrations/20261130_05_ai_visibility.sql", import.meta.url), "utf8"));
  await pg.exec(`
    INSERT INTO ai_visibility_settings (establishment_id, city, questions) VALUES
      (1, 'Leiria', '["melhor marisco em Leiria"]'), (2, null, '[]'), (3, 'Porto', '["melhor café no Porto"]');
  `);
  const due = await pg.query<any>(DUE_TESTS_SQL, ["2026-11-01"]);
  assert.deepEqual(due.rows.map((r) => [r.id, r.plan]), [[1, "starter"], [3, "trial"]]);
  await pg.query("INSERT INTO ai_visibility_runs (establishment_id, period, results) VALUES (1, '2026-11-01', '[]')");
  await assert.rejects(pg.query("INSERT INTO ai_visibility_runs (establishment_id, period, results) VALUES (1, '2026-11-01', '[]')"));
  const after = await pg.query<any>(DUE_TESTS_SQL, ["2026-11-01"]);
  assert.deepEqual(after.rows.map((r) => r.id), [3]);
  assert.equal((await pg.query<any>(DUE_TESTS_SQL, ["2026-12-01"])).rows.length, 2);
  await pg.exec("DELETE FROM establishments WHERE id = 1");
  assert.equal((await pg.query<any>("SELECT count(*)::int AS n FROM ai_visibility_runs")).rows[0].n, 0);
});

test("rota: o plano é confirmado antes de guardar e de gastar o teste; tarefa diária liga o passo", () => {
  const rota = readFileSync(new URL("../server/routes/ai-visibility.ts", import.meta.url), "utf8");
  const put = rota.slice(rota.indexOf('router.put("/"'));
  assert.ok(put.indexOf("planAllowsVisibility") < put.indexOf("INSERT INTO ai_visibility_settings"));
  const cron = readFileSync(new URL("../api/cron/sync-reviews.ts", import.meta.url), "utf8");
  assert.match(cron, /runDueVisibilityTests\(\{ deadline:/); // o prazo é testado a correr em agendamento-diario.test.ts
  const svc = readFileSync(new URL("../server/services/ai-visibility-service.ts", import.meta.url), "utf8");
  assert.match(svc, /tools: \[\{ googleSearch: \{\} \}\]/);
  assert.doesNotMatch(svc, /openai|chatgpt/i);
});
