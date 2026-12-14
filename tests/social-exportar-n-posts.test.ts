// Social · botão de exportação: dizia sempre «Exportar os 5 posts», mesmo com menos redes escolhidas (desde o #143).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const page = readFileSync(new URL("../components/SocialPage.tsx", import.meta.url), "utf8");

test("o botão de exportação conta os posts que existem (PT/EN/ES)", () => {
  assert.doesNotMatch(page, /Exportar os 5 posts/);
  assert.match(page, /current\.drafts\.length === 1\s*\? t\('Exportar o post \(ZIP\)', 'Export the post \(ZIP\)', 'Exportar el post \(ZIP\)'\)/);
  assert.match(page, /t\(`Exportar os \$\{current\.drafts\.length\} posts \(ZIP\)`, `Export the \$\{current\.drafts\.length\} posts \(ZIP\)`, `Exportar los \$\{current\.drafts\.length\} posts \(ZIP\)`\)/);
});
