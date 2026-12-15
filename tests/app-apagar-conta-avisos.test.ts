// RJ-11.5 (maqueta aprovada a 15/12/2026): a app mostra, antes de apagar a conta, os mesmos avisos
// da web (Privacidade e dados, #148), incluindo o das fotos e vídeos apagados ao fim de 30 dias.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const web = read("components/PrivacyDataPage.tsx");
const app = read("mobile/src/app/(app)/settings.tsx");

// As chamadas t('pt', 'en', 'es') da lista de avisos da web.
function avisosDaWeb(): string[][] {
  const i = web.indexOf("Isto apaga de forma definitiva");
  const seg = web.slice(i - 10, web.indexOf("</ul>", i));
  return [...seg.matchAll(/t\(('(?:[^'\\]|\\.)*'), ('(?:[^'\\]|\\.)*'), ('(?:[^'\\]|\\.)*')\)/g)].map((m) => m.slice(1, 4));
}

test("a web tem 5 textos (frase de abertura e 4 avisos)", () => {
  assert.equal(avisosDaWeb().length, 5);
});

test("a app mostra os mesmos textos, nas 3 línguas", () => {
  for (const [pt, en, es] of avisosDaWeb()) {
    assert.ok(app.includes(`t(${pt}, ${en}, ${es})`), pt.slice(0, 60));
  }
});

test("inclui o aviso dos 30 dias das fotos e vídeos", () => {
  assert.match(app, /são apagados automaticamente ao fim de 30 dias/);
});

test("os avisos vêm antes do pedido de confirmação", () => {
  const aviso = app.indexOf("Isto apaga de forma definitiva");
  const confirmar = app.indexOf("Para confirmar, escreva o email da conta.");
  assert.ok(aviso >= 0 && confirmar >= 0, "os dois textos têm de existir"); // indexOf dá -1 se faltar (revisão do #165)
  assert.ok(aviso < confirmar);
});

test("a app e a web apagam pelo mesmo pedido, por isso os avisos valem para as duas", () => {
  assert.match(web, /account\/delete/);
  assert.match(app, /api\('\/account\/delete'/);
});

test("a frase de abertura destaca-se pela cor, não pelo negrito (a letra Max só tem o peso normal)", () => {
  assert.match(app, /<Text style=\{\{ color: colors\.texto \}\}>\{t\('Isto apaga/);
  assert.doesNotMatch(app, /fontWeight/);
});
