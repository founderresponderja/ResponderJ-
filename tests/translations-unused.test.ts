// 08/12/2026 (handoff #3): utils/translations.ts tinha ~100 chaves de ecrãs que já não existem
// (CRM, «Pipeline valor», calendário social, descoberta, gerador antigo). Este teste impede que voltem:
// cada chave em português tem de ser usada no código, e EN e ES têm exatamente as mesmas chaves.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { translations } from "../utils/translations.ts";

const ROOT = new URL("..", import.meta.url);
// Chaves lidas de forma dinâmica (components/PricingSection.tsx, NAME_KEY).
const DYNAMIC = new Set(["pricing.trial", "pricing.regular", "pricing.pro", "pricing.agency"]);

function leaves(obj: any, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === "object" ? leaves(v, `${prefix}${k}.`) : [`${prefix}${k}`]);
}

test("todas as chaves de tradução são usadas no código", () => {
  const files = execSync("git ls-files '*.ts' '*.tsx'", { cwd: ROOT }).toString().trim().split("\n")
    .filter((f) => f !== "utils/translations.ts" && !f.startsWith("tests/") && !f.startsWith("mobile/"));
  const code = files.map((f) => readFileSync(new URL(f, ROOT), "utf8")).join("\n");
  const unused = leaves(translations.pt)
    .filter((k) => !DYNAMIC.has(k))
    .filter((k) => !new RegExp(`\\.${k.split(".").pop()}\\b`).test(code));
  assert.deepEqual(unused, []);
});

test("EN e ES têm as mesmas chaves que PT", () => {
  const pt = leaves(translations.pt).sort();
  assert.deepEqual(leaves(translations.en).sort(), pt);
  assert.deepEqual(leaves(translations.es).sort(), pt);
});
