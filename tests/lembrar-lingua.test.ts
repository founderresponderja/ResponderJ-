// Lembrar a língua escolhida ao recarregar a página (decisão do Luís a 16/12/2026) e o tema claro/escuro (23/12/2026: a
// página de cookies já o prometia). Só com o consentimento «Funcionais», a categoria em que a página de cookies os põe.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const mem = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => (mem.has(k) ? mem.get(k)! : null),
  setItem: (k: string, v: string) => void mem.set(k, String(v)),
  removeItem: (k: string) => void mem.delete(k),
};
const { linguaGuardada, lembrarLingua, temaGuardado, lembrarTema } = await import("../lib/ui-lang-store.ts");
const consentir = (functional: boolean) => mem.set("cookie-consent", JSON.stringify({ essential: true, functional }));

beforeEach(() => mem.clear());

test("com consentimento «Funcionais», guarda e devolve a língua escolhida", () => {
  consentir(true);
  lembrarLingua("en");
  assert.equal(mem.get("rj-lang"), "en");
  assert.equal(linguaGuardada(), "en");
});

test("sem consentimento «Funcionais», não guarda nada e apaga o que houver", () => {
  mem.set("rj-lang", "es");
  assert.equal(linguaGuardada(), null);
  consentir(false);
  lembrarLingua("es");
  assert.equal(mem.has("rj-lang"), false);
});

test("retirar o consentimento apaga a língua guardada; valor inválido é ignorado", () => {
  consentir(true); lembrarLingua("es");
  consentir(false); lembrarLingua("es");
  assert.equal(mem.has("rj-lang"), false);
  consentir(true); mem.set("rj-lang", "fr");
  assert.equal(linguaGuardada(), null);
  mem.set("cookie-consent", "{estragado");
  assert.equal(linguaGuardada(), null);
});

test("o tema segue a mesma regra: guarda-se com o consentimento, apaga-se sem ele", () => {
  lembrarTema("dark");
  assert.equal(mem.has("rj-tema"), false);
  consentir(true); lembrarTema("dark");
  assert.equal(temaGuardado(), "dark");
  mem.set("rj-tema", "azul");
  assert.equal(temaGuardado(), null);
  consentir(false); lembrarTema("dark");
  assert.equal(mem.has("rj-tema"), false);
  assert.equal(temaGuardado(), null);
});

test("o App começa na língua guardada e lembra cada mudança; guardar o consentimento atualiza-a", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.match(app, /useState<Language>\(\(\) => linguaGuardada\(\) \?\? 'pt'\)/);
  assert.match(app, /setAppLang\(currentLang\); lembrarLingua\(currentLang\);/);
  assert.match(app, /useState<Theme>\(\(\) => temaGuardado\(\) \?\? 'light'\)/);
  assert.match(app, /lembrarTema\(theme\);\n\s*\}, \[theme\]\);/);
  const cookies = readFileSync(new URL("../components/CookieManagementPage.tsx", import.meta.url), "utf8");
  assert.match(cookies, /localStorage\.setItem\("cookie-consent-date", date\);\n\s*\/\/[^\n]*\n\s*lembrarLingua\(getAppLang\(\)\);\n\s*if \(prefs\) lembrarTema\(prefs\.theme\);/);
});

test("o estado interno da língua (Clerk, <html lang>) já começa na língua guardada, sem passar por pt", async () => {
  mem.clear(); consentir(true); mem.set("rj-lang", "es");
  const el: any = { lang: "pt-PT" };
  (globalThis as any).document = { documentElement: el };
  const m = await import("../lib/ui-lang-store.ts?inicio=" + Date.now());
  assert.equal(m.getAppLang(), "es");
  assert.equal(el.lang, "es-ES");
  delete (globalThis as any).document;
});

test("o index.html abre logo em escuro a quem o escolheu, sem esperar pelo código; a página /avaliar fica clara", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const script = html.match(/<script>([\s\S]*?)<\/script>/)![1];
  assert.ok(html.indexOf(script) < html.indexOf("<body"), "antes da primeira pintura");
  const abre = (pathname = "/") => {
    const classes: string[] = [];
    new Function("localStorage", "document", "location", script)(localStorage, { documentElement: { classList: { add: (c: string) => classes.push(c) } } }, { pathname });
    return classes.includes("dark");
  };
  consentir(true); lembrarTema("dark");
  assert.equal(abre(), true);
  assert.equal(abre("/avaliar/abc12345"), false);
  lembrarTema("light");
  assert.equal(abre(), false);
  mem.set("rj-tema", "dark"); consentir(false);
  assert.equal(abre(), false, "sem consentimento não se lê");
  mem.set("cookie-consent", "{estragado");
  assert.equal(abre(), false);
});

test("os formulários da Clerk leem-se no modo escuro (entrar, criar conta e a janela do convite)", async () => {
  const { CLERK_ESCURO: c, clerkVariables, clerkJanela } = await import("../lib/clerk-appearance.ts");
  const luz = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const contraste = (a: string, b: string) => (Math.max(luz(a), luz(b)) + 0.05) / (Math.min(luz(a), luz(b)) + 0.05);
  for (const [letra, fundo] of [[c.colorText, c.colorBackground], [c.colorTextSecondary, c.colorBackground], [c.colorPrimary, c.colorBackground], [c.colorInputText, c.colorInputBackground], [c.colorTextOnPrimaryBackground, "#0F5F66"]])
    assert.ok(contraste(letra, fundo) >= 4.5, `${letra} em ${fundo}: ${contraste(letra, fundo).toFixed(1)}`);
  assert.equal(clerkVariables("light"), undefined, "no modo claro nada muda");
  assert.equal(clerkJanela("light"), undefined);
  const le = (f: string) => readFileSync(new URL(`../components/${f}.tsx`, import.meta.url), "utf8");
  for (const f of ["LoginPage", "RegisterPage"]) assert.match(le(f), /variables: clerkVariables\(theme\)/);
  assert.equal(le("InvitePage").match(/appearance: clerkJanela\(theme\)/g)?.length, 2);
  assert.equal(le("InvitePage").match(/<Preferencias /g)?.length, 2, "convite: língua e modo escuro nos dois estados");
});
