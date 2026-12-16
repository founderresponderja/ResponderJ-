// Lembrar a língua escolhida ao recarregar a página (decisão do Luís a 16/12/2026). Só com o
// consentimento «Funcionais», porque a Política de Cookies põe a «Preferência de idioma» nessa categoria.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const mem = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => (mem.has(k) ? mem.get(k)! : null),
  setItem: (k: string, v: string) => void mem.set(k, String(v)),
  removeItem: (k: string) => void mem.delete(k),
};
const { linguaGuardada, lembrarLingua } = await import("../lib/ui-lang-store.ts");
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

test("o App começa na língua guardada e lembra cada mudança; guardar o consentimento atualiza-a", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.match(app, /useState<Language>\(\(\) => linguaGuardada\(\) \?\? 'pt'\)/);
  assert.match(app, /setAppLang\(currentLang\); lembrarLingua\(currentLang\);/);
  const cookies = readFileSync(new URL("../components/CookieManagementPage.tsx", import.meta.url), "utf8");
  assert.match(cookies, /localStorage\.setItem\("cookie-consent-date", date\);\n\s*\/\/[^\n]*\n\s*lembrarLingua\(getAppLang\(\)\);/);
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
