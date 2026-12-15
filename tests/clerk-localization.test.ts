// Ecrãs de login e registo do Clerk em português europeu (estavam em inglês no site).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { clerkLocalization } from "../lib/clerk-localization.ts";

const BRASIL = /(Registre|registro|você|\bsenha|usuário|cadastr|\bcontato\b|fazer login|faça login|Login realizado)/i;

function strings(o: any, path = ""): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  for (const [k, v] of Object.entries(o || {})) {
    const q = path ? `${path}.${k}` : k;
    if (typeof v === "string") out.push([q, v]);
    else if (v && typeof v === "object") out.push(...strings(v, q));
  }
  return out;
}

test("o site passa a tradução ao ClerkProvider, na língua da app", () => {
  const src = readFileSync(new URL("../index.tsx", import.meta.url), "utf8");
  assert.match(src, /localization=\{clerkLocalizationFor\(lang\)\}/);
});

test("botões e campos principais em português", () => {
  const l: any = clerkLocalization;
  assert.equal(l.socialButtonsBlockButton, "Continuar com {{provider|titleize}}");
  assert.equal(l.formFieldLabel__password, "Palavra-passe");
  assert.equal(l.signUp.start.title, "Criar a sua conta");
  assert.equal(l.signIn.start.actionLink, "Criar conta");
});

test("sem expressões do Brasil nos ecrãs de entrar e criar conta", () => {
  const l: any = clerkLocalization;
  const visible = [
    ...strings(l.signIn, "signIn"), ...strings(l.signUp, "signUp"), ...strings(l.unstable__errors, "unstable__errors"),
    ...Object.entries(l).filter(([k, v]) => typeof v === "string" && /^(form|socialButtons|dividerText|footer)/.test(k)) as Array<[string, string]>,
  ];
  const bad = visible.filter(([, v]) => BRASIL.test(v));
  assert.deepEqual(bad, []);
});
