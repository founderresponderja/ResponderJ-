// Revisão do PR #156: as estrelas da gaveta não diziam qual estava escolhida; o espanhol tratava por «tú».
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("as estrelas da gaveta dizem ao leitor de ecrã qual está escolhida", () => {
  assert.match(read("components/Inbox.tsx"), /onClick=\{\(\) => setManualRating\(n\)\}\s*aria-pressed=\{manualRating === n\}/);
});

test("o espanhol trata o cliente por «usted»", () => {
  const tr = read("utils/translations.ts");
  const es = tr.slice(tr.indexOf("\n  es: {"));
  for (const tu of ["respondiste", "Pégala", "pulsa «", "Selecciona una", "cópialo", "— elige —", "Elige una", "Déjalo", "Rellénalo", "Vuelve a conectar", "¿No tienes", "Accede a tu", "tus cuentas", "tu contenido", "tu región", "tu plan", "Conéctalo"]) {
    assert.ok(!es.includes(tu), `ainda trata por «tú»: ${tu}`);
  }
});

// Revisão do PR #157.
test("«1 estrela» no singular nas três línguas; «Estado de los créditos» em espanhol", () => {
  assert.match(read("components/Inbox.tsx"), /n === 1 \? t\.manualRatingStar : t\.manualRatingStars/);
  const tr = read("utils/translations.ts");
  for (const s of ['manualRatingStar: "1 estrela"', 'manualRatingStar: "1 star"', 'manualRatingStar: "1 estrella"', 'creditsStatus: "Estado de los créditos"']) assert.ok(tr.includes(s), s);
});
