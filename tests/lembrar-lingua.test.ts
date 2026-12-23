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
  mem.clear(); consentir(true); mem.set("rj-lang", "es"); mem.set("rj-tema", "dark");
  const classes: string[] = [];
  const el: any = { lang: "pt-PT", classList: { add: (c: string) => void classes.push(c) } };
  (globalThis as any).document = { documentElement: el };
  const m = await import("../lib/ui-lang-store.ts?inicio=" + Date.now());
  assert.equal(m.getAppLang(), "es");
  assert.equal(el.lang, "es-ES");
  assert.deepEqual(classes, ["dark"], "abre logo em escuro, sem um clarão");
  delete (globalThis as any).document;
});
