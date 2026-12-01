// Perfil do negócio: site e palavras-chave nos campos certos e só campos permitidos.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { businessProfileValues } from "../server/services/business-profile-logic.ts";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("só campos permitidos: não dá para mudar o dono nem os códigos das páginas públicas", () => {
  const r = businessProfileValues({ name: " O Pátio ", userId: 999, id: 5, complaintsToken: "x", reviewPageToken: "y", website: "https://opatio.pt", keywords: "marisco, Lisboa ,," });
  assert.equal(r.ok, true);
  assert.deepEqual((r as any).values, { name: "O Pátio", website: "https://opatio.pt", keywords: ["marisco", "Lisboa"] });
  assert.equal(businessProfileValues({ name: "" }).ok, false);
  assert.equal(businessProfileValues({ website: "javascript:alert(1)" }).ok, false);
  assert.equal(businessProfileValues({ logoUrl: "https://opatio.pt/logo.png" }).ok, true);
  assert.equal(businessProfileValues({ logoUrl: "data:image/svg+xml;base64,AAA" }).ok, false);
});

test("a rota usa a lista de campos permitidos e o ecrã grava site e palavras-chave nos campos certos", () => {
  const routes = read("server/routes.ts");
  const post = routes.slice(routes.indexOf("app.post('/api/business-profile'"), routes.indexOf("// Generate Response"));
  assert.doesNotMatch(post, /\.\.\.req\.body/);
  assert.match(post, /businessProfileValues\(req\.body\)/);
  const page = read("components/BusinessProfilePage.tsx");
  assert.match(page, /website: profile\.website\.trim\(\) \|\| null/);
  assert.match(page, /keywords: profile\.keywords/);
  assert.doesNotMatch(page, /logoUrl: profile\.website|platformIds: profile\.keywords/);
  assert.equal((routes.match(/localSeoKeywords: Array\.isArray\(businessProfile\?\.keywords\)/g) || []).length, 2, "a IA usa as palavras-chave");
});

test("migração: colunas novas sem mexer nos dados existentes", async () => {
  const pg = new PGlite();
  await pg.exec("CREATE TABLE establishments (id serial PRIMARY KEY, name text, logo_url text, platform_ids jsonb); INSERT INTO establishments (name, logo_url) VALUES ('A', 'data:image/png;base64,AA');");
  await pg.exec(read("migrations/20261201_02_establishment_website_keywords.sql"));
  await pg.exec(read("migrations/20261201_02_establishment_website_keywords.sql"));
  const { rows } = await pg.query<any>("SELECT logo_url, website, keywords FROM establishments");
  assert.deepEqual(rows[0], { logo_url: "data:image/png;base64,AA", website: null, keywords: null });
});
