// RJ-11.6: app com leitor de ecrã (TalkBack no Android, VoiceOver no iPhone).
// - Campos de texto anunciados com o rótulo (antes: «caixa de edição»).
// - Botões a carregar mantêm o nome (antes: só «botão, ocupado»).
// - Erros anunciados também no iPhone (o VoiceOver ignora role="alert" e liveRegion).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const root = new URL("../mobile/src/", import.meta.url).pathname;
const ui = readFileSync(join(root, "components/ui.tsx"), "utf8");
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? files(p) : p.endsWith(".tsx") ? [p] : []; });

const block = (start: string) => { const i = ui.indexOf(start); assert.ok(i >= 0, start); return ui.slice(i, ui.indexOf("\n}\n", i)); };

test("Campo: o TextInput leva o rótulo e o texto visível não é lido duas vezes", () => {
  const campo = block("export function Campo(");
  assert.match(campo, /<TextInput\s+accessibilityLabel=\{rotulo\}/);
  assert.match(campo, /<Text accessibilityElementsHidden style=/);
  // No Android o rótulo visível fica ao alcance do TalkBack (revisão do #164).
  assert.doesNotMatch(campo, /importantForAccessibility="no"/);
});

test("Botao: o nome fica mesmo enquanto carrega", () => {
  const botao = block("export function Botao(");
  assert.match(botao, /accessibilityLabel=\{titulo\}/);
  assert.match(botao, /accessibilityState=\{\{ busy: aCarregar, disabled: desativado \}\}/);
  // Indisponível (sem rede, 21/12/2026): não reage ao toque e o leitor de ecrã diz «indisponível».
  assert.match(botao, /onPress=\{aCarregar \|\| desativado \? undefined : onPress\}/);
});

test("TextoErro anuncia a mensagem quando aparece ou muda", () => {
  const erro = block("export function TextoErro(");
  // Regras por sistema em lib/anunciar-erro.ts; o erro repetido é testado em app-erro-repetido.test.ts.
  assert.match(erro, /if \(children && anunciarAgora\(anterior\.current, atual, Platform\.OS\)\) AccessibilityInfo\.announceForAccessibility\(children\)/);
  assert.match(erro, /\}, \[children, vez\]\);/);
});

test("nenhum ecrã mostra um erro sem o anunciar", () => {
  const bad: string[] = [];
  for (const f of files(root)) {
    if (f.endsWith("components/ui.tsx")) continue; // o próprio TextoErro
    const src = readFileSync(f, "utf8");
    // Erros vermelhos (colors.perigo) com role="alert" feitos à mão, fora do TextoErro.
    if (/<Text[^>]*colors\.perigo[^>]*accessibilityRole="alert"/.test(src) || /<Text[^>]*accessibilityRole="alert"[^>]*colors\.perigo/.test(src)) bad.push(f);
  }
  assert.deepEqual(bad, []);
});

test("estrelas lidas por extenso no cartão da avaliação; títulos como cabeçalho; «Mais…» como botão", () => {
  assert.match(ui, /accessibilityLabel=\{`\$\{estrelas\(n\)\.falado\}\./);
  assert.doesNotMatch(ui, /accessibilityLabel=\{`\$\{'★'\.repeat/);
  assert.match(block("export function Cabecalho("), /<Text accessibilityRole="header"/);
  assert.match(block("export function Pilula("), /accessibilityRole=\{acao \? 'button' : varias \? 'checkbox' : 'radio'\}/);
  const social = readFileSync(join(root, "app/(app)/social.tsx"), "utf8");
  assert.equal((social.match(/<Pilula acao rotulo=\{t\('Mais…'/g) || []).length, 2);
});
