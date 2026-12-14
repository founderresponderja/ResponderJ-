// Preço e lista dos planos na língua da app (pedido do Luís a 14/12/2026).
// Antes: «€/mês · IVA não aplicável…» só em PT na página «Planos»; o ecrã de faturação mostrava a lista só em PT.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { VAT_NOTE, formatPriceEur, planBullets, PLANS } from "../shared/plans.ts";

test("formatPriceEur fala a língua pedida (PT continua igual por omissão)", () => {
  assert.equal(formatPriceEur(19.99), `19,99 €/mês · ${VAT_NOTE.pt}`);
  assert.equal(formatPriceEur(19.99, "en"), `19,99 €/month · ${VAT_NOTE.en}`);
  assert.equal(formatPriceEur(19.99, "es"), `19,99 €/mes · ${VAT_NOTE.es}`);
  assert.deepEqual([formatPriceEur(0), formatPriceEur(0, "en"), formatPriceEur(0, "es")], ["Grátis", "Free", "Gratis"]);
});

test("planBullets escolhe a lista da língua", () => {
  assert.deepEqual(planBullets("pro", "pt"), PLANS.pro.marketing.bullets);
  assert.deepEqual(planBullets("pro", "en"), PLANS.pro.marketing.en.bullets);
  assert.deepEqual(planBullets("pro", "es"), PLANS.pro.marketing.es.bullets);
});

test("página «Planos» e ecrã de faturação usam a língua da app", () => {
  const page = readFileSync(new URL("../components/PricingPage.tsx", import.meta.url), "utf8");
  assert.match(page, /formatPriceEur\(PLANS\[key\]\.priceEur, lang\)/);
  const billing = readFileSync(new URL("../components/BillingPage.tsx", import.meta.url), "utf8");
  assert.match(billing, /planBullets\(plan\.id as PlanKey, lang\)/);
  assert.doesNotMatch(billing, /\{plan\.features\.slice\(0, 4\)/);
});
