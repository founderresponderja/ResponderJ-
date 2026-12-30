// Nenhuma chave nos registos: quando a ligação à base de dados cai, o pg põe a ligação inteira dentro do erro.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { inspect } from "node:util";

process.env.DATABASE_URL = "postgresql://dono:segredo-de-ensaio@127.0.0.1:1/ensaio";
const saida: string[] = [];
for (const k of ["log", "warn", "error"] as const) console[k] = (...a: unknown[]) => void saida.push(a.map((x) => (typeof x === "string" ? x : inspect(x, { depth: 6 }))).join(" "));
const { pool, ensureDatabaseConnection } = await import("../server/db.ts");

test("a ligação cai: o registo diz o que falhou, sem a palavra-passe, e o erro deixa de a trazer", () => {
  const erro: any = new Error("Connection terminated unexpectedly");
  erro.client = { config: { connectionString: process.env.DATABASE_URL } };
  assert.match(inspect(erro, { depth: 6 }), /segredo-de-ensaio/); // é isto que o pg entrega
  (pool as any).emit("error", erro, erro.client);
  assert.match(saida.at(-1)!, /Connection terminated unexpectedly/);
  assert.doesNotMatch(saida.join("\n") + inspect(erro, { depth: 6 }), /segredo-de-ensaio/);
});

test("a base de dados não responde: o arranque falha sem mostrar o endereço nem a palavra-passe", async () => {
  await assert.rejects(ensureDatabaseConnection());
  assert.match(saida.join("\n"), /Falha crítica ao conectar/);
  assert.doesNotMatch(saida.join("\n"), /segredo-de-ensaio/);
});

test("nenhuma outra ligação à base de dados fica por limpar", () => {
  const ficheiros = ["server", "api"].flatMap((p) => readdirSync(p, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".ts")).map((f) => `${p}/${f}`));
  assert.deepEqual(ficheiros.filter((f) => /new (Pool|Client)\(/.test(readFileSync(f, "utf8"))), ["server/db.ts"]);
});
