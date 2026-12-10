// Limpeza pedida pelo Luís a 10/12/2026: restos do modelo do AI Studio e das API keys.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("vite.config não injeta chaves do Gemini no código do browser", () => {
  assert.doesNotMatch(read("vite.config.ts"), /GEMINI_API_KEY|process\.env\.API_KEY/);
});

test("ficheiros do modelo do AI Studio retirados", () => {
  assert.equal(existsSync(new URL("../metadata.json", import.meta.url)), false);
  assert.doesNotMatch(read("README.md"), /AI Studio|ai\.studio/i);
});

test("as rotas do guia e do estado das API keys deixam de existir (qualquer conta com sessão via que chaves havia)", () => {
  assert.equal(existsSync(new URL("../server/routes/api-keys-guide.ts", import.meta.url)), false);
  assert.doesNotMatch(read("server/routes.ts"), /api-keys-guide|registerApiKeysGuideRoutes/);
  assert.equal(existsSync(new URL("../server/services/pdf-generator.ts", import.meta.url)), false);
});

test(".env.example só tem variáveis em uso (sem AI Studio, OpenAI nem SendGrid)", () => {
  const env = read(".env.example");
  for (const k of ["GEMINI_API_KEY", "OPENAI_API_KEY", "SENDGRID_API_KEY", "AI Studio"]) assert.ok(!env.includes(k), `ainda tem ${k}`);
  assert.doesNotMatch(env, /^API_KEY=/m);
});

test("auditoria de segurança verifica as credenciais da IA reais, não GEMINI_API_KEY", () => {
  assert.doesNotMatch(read("server/services/security-audit-service.ts"), /GEMINI_API_KEY/);
});
