// RJ-A11Y.1: os ecrãs do Clerk e o atributo lang da página seguem a língua escolhida na app.
// Antes: Clerk sempre em português e <html lang="pt-PT"> sempre, mesmo com a app em EN/ES
// (o leitor de ecrã lia inglês com voz portuguesa).
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { enGB } from "@clerk/localizations";
import { clerkLocalization, clerkLocalizationEs, clerkLocalizationFor } from "../lib/clerk-localization.ts";

const src = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

function strings(o: any, path = ""): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  for (const [k, v] of Object.entries(o || {})) {
    const q = path ? `${path}.${k}` : k;
    if (typeof v === "string") out.push([q, v]);
    else if (v && typeof v === "object") out.push(...strings(v, q));
  }
  return out;
}
const visible = (l: any): Array<[string, string]> => [
  ...strings(l.signIn, "signIn"), ...strings(l.signUp, "signUp"), ...strings(l.unstable__errors, "unstable__errors"),
  ...(Object.entries(l).filter(([k, v]) => typeof v === "string" && /^(form|socialButtons|dividerText|footer|signIn|signUp)/.test(k)) as Array<[string, string]>),
];

describe("clerkLocalizationFor", () => {
  test("português por omissão, inglês e espanhol", () => {
    assert.equal(clerkLocalizationFor("pt"), clerkLocalization);
    assert.equal(clerkLocalizationFor("en"), enGB);
    assert.equal(clerkLocalizationFor("es"), clerkLocalizationEs);
  });
});

describe("espanhol por «usted» (#157)", () => {
  // Formas de «tú» que o pacote es-ES do Clerk usava nestes ecrãs.
  const TU = /\b(tu|tus|tú|ti|contigo|tienes|puedes|has|estás|serás|recibiste|olvidaste|introduce|usa|entra|revisa|selecciona|crea|inicia|únete|unirte|registrarte|contáctanos|obtén|aceptas|inténtalo|acórtala|te)\b/i;
  test("sem «tú» nos ecrãs de entrar e criar conta", () => {
    const bad = visible(clerkLocalizationEs).filter(([, v]) => TU.test(v.replace(/\{\{[^}]*\}\}/g, "")));
    assert.deepEqual(bad, []);
  });
  test("textos principais", () => {
    const l: any = clerkLocalizationEs;
    assert.equal(l.signUp.start.title, "Cree su cuenta");
    assert.equal(l.signIn.start.actionText, "¿No tiene cuenta?");
    assert.equal(l.formFieldAction__forgotPassword, "¿Ha olvidado su contraseña?");
  });
});

test("a página pública /avaliar também põe o lang da página (revisão do #160)", () => {
  assert.match(src("components/PublicReviewPage.tsx"), /document\.documentElement\.lang = localeOf\(lang\)/);
});

describe("<html lang> e Clerk seguem a língua da app", () => {
  test("setAppLang muda o atributo lang da página", async () => {
    const el: any = { lang: "pt-PT" };
    (globalThis as any).document = { documentElement: el };
    const { setAppLang, getAppLang } = await import("../lib/ui-lang-store.ts");
    setAppLang("en"); assert.equal(el.lang, "en-GB"); assert.equal(getAppLang(), "en");
    setAppLang("es"); assert.equal(el.lang, "es-ES");
    setAppLang("pt"); assert.equal(el.lang, "pt-PT");
    delete (globalThis as any).document;
  });
  test("o App avisa a cada mudança de língua", () => {
    assert.match(src("App.tsx"), /useEffect\(\(\) => \{ setAppLang\(currentLang\); lembrarLingua\(currentLang\); \}, \[currentLang\]\)/);
  });
  test("o ClerkProvider usa a língua da app", () => {
    const index = src("index.tsx");
    assert.match(index, /const lang = useAppLang\(\);/);
    assert.match(index, /localization=\{clerkLocalizationFor\(lang\)\}/);
    assert.doesNotMatch(index, /localization=\{clerkLocalization\}/);
  });
});
