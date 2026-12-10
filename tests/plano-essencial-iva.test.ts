// Decisões do Luís a 03/12/2026: o plano de 19,99 € chama-se «Essencial» (como no site da Amplia
// e no Stripe) e o regime de IVA é isento (art. 53.º do CIVA), por isso nenhum preço leva «+ IVA».
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { PLANS, VAT_NOTE, formatPriceEur } from "../shared/plans.ts";
import { plansSummary } from "../server/services/sofia-public.ts";
import { LEGAL_VERSIONS } from "../shared/legal-versions.ts";

const ROOTS = ["App.tsx", "index.html", "components", "server", "shared", "utils", "mobile/src"];

const files = (p: string): string[] =>
  statSync(p).isDirectory() ? readdirSync(p).flatMap((f) => files(join(p, f))) : /\.(tsx?|html)$/.test(p) ? [p] : [];

const visible = ROOTS.flatMap(files);

test("o plano de 19,99 € chama-se Essencial (o nome interno continua «starter»)", () => {
  assert.equal(PLANS.starter.label, "Essencial");
  assert.equal(PLANS.starter.priceEur, 19.99);
  // Nenhum texto visível em PT/EN/ES diz «Starter» (fica só a chave interna `starter`).
  for (const f of visible) {
    assert.doesNotMatch(readFileSync(f, "utf8"), /\bStarter\b/, f);
  }
});

test("regime isento: nenhum preço leva «+ IVA» / «+ VAT»", () => {
  for (const f of visible) {
    const src = readFileSync(f, "utf8");
    assert.doesNotMatch(src, /\+\s*(IVA|VAT)\b|\+\s*\{?\s*(tr|pick)\([^)]*'IVA'/, f);
    assert.doesNotMatch(src, /Acresce IVA|VAT is added|Se añade el IVA|não incluem IVA/, f);
  }
  assert.equal(formatPriceEur(19.99), `19,99 €/mês · ${VAT_NOTE.pt}`);
  for (const lang of ["pt", "en", "es"] as const) assert.ok(plansSummary(lang).includes(VAT_NOTE[lang]), lang);
});

test("Termos com a isenção de IVA (desde a versão 2026-12-03)", () => {
  // Versões posteriores (ex.: 2026-12-10, fotos do Social) continuam a ter de incluir a isenção.
  assert.ok(LEGAL_VERSIONS.terms >= "2026-12-03", LEGAL_VERSIONS.terms);
  const terms = readFileSync("components/TermsAndConditionsPage.tsx", "utf8");
  assert.match(terms, new RegExp(`versão ${LEGAL_VERSIONS.terms}`));
  assert.match(terms, /isento de IVA ao abrigo do artigo 53\.º do Código do IVA/);
});
