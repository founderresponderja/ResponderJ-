// Tabela social_images contra um Postgres verdadeiro (PGlite), com as migrações reais.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const pg = new PGlite();
const mig = (f: string) => readFileSync(new URL(`../migrations/${f}`, import.meta.url), "utf8");

before(async () => {
  await pg.exec("CREATE TABLE users (id serial PRIMARY KEY); INSERT INTO users DEFAULT VALUES; INSERT INTO users DEFAULT VALUES;");
  await pg.exec(mig("20261130_01_social_generations.sql"));
  await pg.exec(mig("20261130_03_social_images.sql"));
});

test("guarda e devolve os bytes da imagem iguais, com o texto alternativo", async () => {
  const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 255]);
  const { rows: gen } = await pg.query<{ id: number }>("INSERT INTO social_generations (user_id, kind) VALUES (1, 'image') RETURNING id");
  const { rows } = await pg.query<{ id: number }>(
    "INSERT INTO social_images (user_id, generation_id, mime, data, alt_text) VALUES ($1, $2, $3, $4, $5) RETURNING id",
    [1, gen[0].id, "image/png", bytes, "Uma chávena de café"]);
  const { rows: back } = await pg.query<{ mime: string; data: Uint8Array; alt_text: string }>(
    "SELECT mime, data, alt_text FROM social_images WHERE id = $1 AND user_id = $2", [rows[0].id, 1]);
  assert.equal(back[0].mime, "image/png");
  assert.deepEqual(Array.from(back[0].data), Array.from(bytes));
  assert.equal(back[0].alt_text, "Uma chávena de café");
  const { rows: other } = await pg.query("SELECT 1 FROM social_images WHERE id = $1 AND user_id = $2", [rows[0].id, 2]);
  assert.equal(other.length, 0, "outro utilizador não a encontra");
});

test("apagar a conta apaga as imagens", async () => {
  await pg.query("INSERT INTO social_images (user_id, mime, data) VALUES (2, 'image/png', '\\x00')");
  await pg.query("DELETE FROM users WHERE id = 2");
  const { rows } = await pg.query("SELECT 1 FROM social_images WHERE user_id = 2");
  assert.equal(rows.length, 0);
});
