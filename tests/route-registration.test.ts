// RJ-0.1: uma falha ao registar um grupo de rotas já não esconde os seguintes nem fica em silêncio.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerRouteGroups } from "../server/utils/route-registration.ts";

test("um grupo que falha não impede os seguintes e é reportado", async () => {
  const done: string[] = [];
  const reported: string[] = [];
  const failures = await registerRouteGroups([
    { name: "a", register: () => { done.push("a"); } },
    { name: "b", register: async () => { throw new Error("módulo em falta"); } },
    { name: "billing", register: () => { done.push("billing"); } },
  ], (f) => reported.push(`${f.name}: ${f.message}`));
  assert.deepEqual(done, ["a", "billing"]);
  assert.deepEqual(reported, ["b: módulo em falta"]);
  assert.equal(failures.length, 1);
});

test("um aviso que falha não impede o arranque", async () => {
  const done: string[] = [];
  await registerRouteGroups([
    { name: "x", register: () => { throw new Error("x"); } },
    { name: "y", register: () => { done.push("y"); } },
  ], () => { throw new Error("sem base de dados"); });
  assert.deepEqual(done, ["y"]);
});

test("routes.ts regista faturação, caixa de entrada e avaliações em grupos separados, sem o catch silencioso", () => {
  const src = readFileSync(new URL("../server/routes.ts", import.meta.url), "utf8");
  assert.ok(!src.includes("Algumas rotas administrativas não foram carregadas"));
  for (const name of ["billing", "inbox", "reviews", "errors"]) assert.match(src, new RegExp(`name: "${name}"`));
  assert.ok(!/testEmails/.test(src), "exceção dos emails de teste retirada");
});
