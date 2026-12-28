// RJ-11.5 (maqueta aprovada a 15/12/2026): página pública /apagar-conta.
// A Google Play pede um endereço na web que explique como pedir a exclusão da conta sem reinstalar a app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const PAGINA = "components/DeleteAccountInfoPage.tsx";
const pagina = () => {
  assert.ok(existsSync(new URL(`../${PAGINA}`, import.meta.url)), "a página /apagar-conta não existe");
  return read(PAGINA);
};
const web = read("components/PrivacyDataPage.tsx");
const app = read("mobile/src/app/(app)/settings.tsx");
const T = /t\(('(?:[^'\\]|\\.)*'), ('(?:[^'\\]|\\.)*'), ('(?:[^'\\]|\\.)*')\)/g;

test("o endereço /apagar-conta abre a página, também a partir do rodapé", () => {
  const a = read("App.tsx");
  assert.match(a, /path === '\/apagar-conta'\) \{\n\s+setCurrentView\('delete-account'\)/);
  assert.match(a, /'delete-account': '\/apagar-conta'/);
  assert.match(a, /currentView === 'delete-account' && <DeleteAccountInfoPage /);
  assert.match(read("components/PublicChrome.tsx"), /href="\/apagar-conta"/);
  assert.match(read("components/LandingPage.tsx"), /href="\/apagar-conta"/);
});

test("entra no sitemap, no pré-render e na verificação de acessibilidade", () => {
  assert.match(read("public/sitemap.xml"), /<loc>https:\/\/www\.responderja\.pt\/apagar-conta<\/loc>/);
  assert.match(read("shared/public-pages.json"), /"\/apagar-conta": \{\n\s+"title": "Apagar a conta \| Responder Já"/);
  assert.match(read("scripts/prerender-entry.tsx"), /'\/apagar-conta': \{ page: <DeleteAccountInfoPage/);
  assert.match(read("scripts/a11y-check/run_axe.py"), /'\/apagar-conta'/);
});

test("os 4 avisos são iguais aos de Privacidade e dados (e da app), nas 3 línguas", () => {
  const i = web.indexOf("Isto apaga de forma definitiva");
  assert.ok(i >= 0, "frase de abertura não encontrada");
  const avisos = [...web.slice(i - 10, web.indexOf("</ul>", i)).matchAll(T)].slice(1).map((m) => `t(${m[1]}, ${m[2]}, ${m[3]})`);
  assert.equal(avisos.length, 4);
  const p = pagina();
  for (const a of avisos) {
    assert.ok(p.includes(a), `falta na página: ${a.slice(0, 70)}`);
    assert.ok(app.includes(a), `falta na app: ${a.slice(0, 70)}`);
  }
});

test("os nomes dos botões e menus da página existem mesmo na app ou no site", () => {
  const p = pagina();
  const destaques = [...p.matchAll(/<span className=\{destaque\}>\{(t\([^}]*\))\}<\/span>/g)].map((m) => m[1]);
  assert.ok(destaques.length >= 6, `só ${destaques.length} nomes de botões/menus`);
  const fontes = web + app + read("components/MainApp.tsx") + read("mobile/src/app/(app)/_layout.tsx");
  for (const d of destaques) assert.ok(fontes.includes(d), `nome que não existe na app nem no site: ${d}`);
});

test("quem já não consegue entrar tem o contacto e o prazo, com o mesmo assunto no texto e no link", () => {
  const p = pagina();
  assert.match(p, /const assunto = t\('Apagar conta', 'Delete account', 'Eliminar cuenta'\);/);
  assert.match(p, /href=\{`mailto:dpo@ampliasolutions\.pt\?subject=\$\{encodeURIComponent\(assunto\)\}`\}/);
  assert.equal((p.match(/o assunto «\$\{assunto\}»|the subject "\$\{assunto\}"|el asunto «\$\{assunto\}»/g) || []).length, 3);
  assert.doesNotMatch(p, /subject=Apagar%20conta/);
  assert.match(p, /Respondemos no prazo de um mês, conforme o RGPD\./);
  assert.match(read("components/PrivacyPolicyPage.tsx"), /dpo@ampliasolutions\.pt/);
});

test("no site, Privacidade e dados também está ao alcance sem plano ativo (RJ-11.5, maqueta de 15/12/2026)", () => {
  const p = pagina();
  // Já não é preciso avisar que o menu exige plano: o ecrã de planos e a janela de fim de teste dão acesso.
  assert.doesNotMatch(p, /só aparece com um plano ativo/);
  assert.match(p, /'Se já não consegue entrar', 'If you can no longer sign in', 'Si ya no puede entrar'/);
});

test("a frase de abertura não contradiz os 30 dias das fotos e vídeos", () => {
  assert.match(pagina(), /salvo o que a lei obriga a guardar e o indicado abaixo\./);
});

test("com sessão iniciada, «Entrar» abre a app; o título da página é o do pré-render", () => {
  const a = read("App.tsx");
  assert.match(a, /onLogin=\{\(\) => handleNavigation\(isSignedIn \? 'app' : 'login'\)\}/);
  assert.match(a, /: pageMeta\(path, blogArticles\)/);
  assert.match(read("scripts/prerender-static.mjs"), /const meta = pageMeta\(p, BLOG_ARTICLES\)/);
});
