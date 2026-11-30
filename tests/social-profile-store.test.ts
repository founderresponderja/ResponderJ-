// Gravação do perfil de redes sociais contra um Postgres verdadeiro (PGlite, em memória),
// com a migração real da tabela. Prova que duas gravações em simultâneo não se apagam.
import { test, describe, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { saveProfilePatch, splitProfilePatch, type Query } from "../server/services/social-profile-store.ts";

const pg = new PGlite();
const query: Query = (text, params) => pg.query(text, params) as any;

before(async () => {
  await pg.exec(`
    CREATE TABLE users (id serial PRIMARY KEY);
    CREATE TABLE establishments (id serial PRIMARY KEY, user_id integer NOT NULL);
    INSERT INTO users DEFAULT VALUES; INSERT INTO users DEFAULT VALUES;
    INSERT INTO establishments (user_id) VALUES (1);
  `);
  await pg.exec(readFileSync(new URL("../migrations/20261130_02_social_profiles.sql", import.meta.url), "utf8"));
});

const fieldsOf = async (userId: number, est: number | null) => {
  const { rows } = await pg.query<{ fields: any }>(
    "SELECT fields FROM social_profiles WHERE user_id = $1 AND establishment_id IS NOT DISTINCT FROM $2", [userId, est]);
  return rows.map((r) => r.fields);
};

describe("perfil de redes sociais: gravação atómica", () => {
  test("separar o pedido: valores a gravar e campos a apagar", () => {
    assert.deepEqual(splitProfilePatch({ tone: "warm", contact: null }), { set: { tone: "warm" }, remove: ["contact"] });
  });

  test("duas gravações em simultâneo sobre um perfil existente: as duas alterações ficam", async () => {
    await saveProfilePatch(query, 1, null, { tone: "warm" });
    await Promise.all([
      saveProfilePatch(query, 1, null, { displayName: "O Lagar" }),
      saveProfilePatch(query, 1, null, { contact: "Reservas: 219 000 000" }),
    ]);
    assert.deepEqual(await fieldsOf(1, null), [{ tone: "warm", displayName: "O Lagar", contact: "Reservas: 219 000 000" }]);
  });

  test("duas primeiras gravações em simultâneo (perfil ainda não existe): uma só linha com os dois campos", async () => {
    await Promise.all([
      saveProfilePatch(query, 1, 1, { tone: "professional" }),
      saveProfilePatch(query, 1, 1, { hashtags: "#Ericeira" }),
    ]);
    assert.deepEqual(await fieldsOf(1, 1), [{ tone: "professional", hashtags: "#Ericeira" }]);
  });

  test("apagar um campo em simultâneo com outra alteração não perde nenhuma das duas", async () => {
    await Promise.all([
      saveProfilePatch(query, 1, null, { tone: null }),
      saveProfilePatch(query, 1, null, { language: "en" }),
    ]);
    const [fields] = await fieldsOf(1, null);
    assert.equal(fields.tone, undefined);
    assert.equal(fields.language, "en");
    assert.equal(fields.displayName, "O Lagar");
  });

  test("devolve os campos resultantes e não toca no perfil de outro utilizador", async () => {
    const out = await saveProfilePatch(query, 2, null, { tone: "urgent" });
    assert.deepEqual(out, { tone: "urgent" });
    assert.equal((await fieldsOf(1, null))[0].tone, undefined);
  });
});
