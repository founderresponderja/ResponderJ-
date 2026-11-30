// Módulo Social: imagens guardadas (endereço assinado), novas tentativas, custo e texto alternativo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  SOCIAL_AI_BUDGET_MS, isTransientAiError, withAiRetry, usageFromResponse, generationLogLine,
  decodeImagePart, signImageLink, verifyImageLink, buildImagePromptWithAlt, altTextFromParts, ALT_TEXT_MAX,
} from "../server/services/social-media-logic.ts";

const SECRET = "segredo-de-teste";

test("o tempo dado à IA cabe dentro do limite da função na Vercel (antes eram 60 s para 60 s)", () => {
  const cfg = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  const maxS = cfg.functions["api/index.ts"].maxDuration;
  assert.ok(SOCIAL_AI_BUDGET_MS + 5_000 <= maxS * 1000, `${SOCIAL_AI_BUDGET_MS} ms + margem > ${maxS} s`);
  const src = readFileSync(new URL("../server/routes/social.ts", import.meta.url), "utf8");
  assert.ok(!src.includes("AI_TIMEOUT_MS = 60_000"));
});

test("erros passageiros repetem; tempo esgotado e pedidos inválidos não", () => {
  assert.equal(isTransientAiError({ status: 503 }), true);
  assert.equal(isTransientAiError({ status: 429 }), true);
  assert.equal(isTransientAiError(new Error("RESOURCE_EXHAUSTED: quota")), true);
  assert.equal(isTransientAiError(new Error("fetch failed")), true);
  assert.equal(isTransientAiError(new Error("timeout")), false);
  assert.equal(isTransientAiError({ status: 400, message: "invalid argument" }), false);
});

test("nova tentativa depois de um erro passageiro, com o tempo que resta", async () => {
  let t = 0;
  const calls: number[] = [];
  const r = await withAiRetry(async (ms) => {
    calls.push(ms);
    if (calls.length === 1) { t += 3_000; throw { status: 503 }; }
    return "ok";
  }, { now: () => t, sleep: async (ms) => { t += ms; }, waitMs: 1_000 });
  assert.equal(r.value, "ok");
  assert.equal(r.attempts, 2);
  assert.equal(calls[0], SOCIAL_AI_BUDGET_MS);
  assert.equal(calls[1], SOCIAL_AI_BUDGET_MS - 4_000);
});

test("sem nova tentativa se já não houver tempo ou se o erro não for passageiro", async () => {
  let t = 0;
  await assert.rejects(withAiRetry(async () => { t += 40_000; throw { status: 503 }; }, { now: () => t, sleep: async () => {} }));
  let n = 0;
  await assert.rejects(withAiRetry(async () => { n++; throw { status: 400 }; }, { now: () => 0, sleep: async () => {} }));
  assert.equal(n, 1);
});

test("custo: tokens lidos da resposta do Gemini, incluindo o raciocínio", () => {
  assert.deepEqual(usageFromResponse({ usageMetadata: { promptTokenCount: 120, candidatesTokenCount: 300, thoughtsTokenCount: 80, totalTokenCount: 500 } }),
    { inputTokens: 120, outputTokens: 380, totalTokens: 500 });
  assert.deepEqual(usageFromResponse({}), { inputTokens: 0, outputTokens: 0, totalTokens: 0 });
  const line = JSON.parse(generationLogLine({ kind: "image", model: "m", userId: 1, ms: 10, attempts: 1, usage: { inputTokens: 1, outputTokens: 2, totalTokens: 3 }, ok: true }));
  assert.equal(line.evt, "social_generation");
  assert.equal(line.usage.totalTokens, 3);
});

test("a imagem da IA passa a bytes; tipos estranhos ou vazios são recusados", () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47]).toString("base64");
  const ok = decodeImagePart({ inlineData: { data: png, mimeType: "image/png" } });
  assert.ok(ok.ok && (ok as any).bytes.length === 4);
  assert.equal(decodeImagePart({ inlineData: { data: png, mimeType: "text/html" } }).ok, false);
  assert.equal(decodeImagePart({}).ok, false);
});

test("endereço assinado: só abre a imagem certa, do utilizador certo, dentro do prazo", () => {
  const now = 1_000_000;
  const link = signImageLink(12, 7, now + 60, SECRET);
  assert.ok(!link.startsWith("data:"), "já não é base64");
  const q = Object.fromEntries(new URL(link, "https://x").searchParams);
  const base = { id: "12", u: q.u, e: q.e, s: q.s };
  assert.deepEqual(verifyImageLink(base, SECRET, now), { ok: true, id: 12, userId: 7 });
  assert.equal(verifyImageLink({ ...base, id: "13" }, SECRET, now).ok, false, "outra imagem");
  assert.equal(verifyImageLink({ ...base, u: "8" }, SECRET, now).ok, false, "outro utilizador");
  assert.equal(verifyImageLink(base, SECRET, now + 61).ok, false, "fora do prazo");
  assert.equal(verifyImageLink(base, "outro-segredo", now).ok, false);
  assert.equal(verifyImageLink({ ...base, s: "abc" }, SECRET, now).ok, false);
});

test("texto alternativo: frase do modelo, limpa e curta; sem ela, a partir da descrição", () => {
  assert.match(buildImagePromptWithAlt("A cozy café", "pt-PT"), /European Portuguese/);
  assert.equal(altTextFromParts([{ inlineData: {} }, { text: "**Uma** chávena de café numa mesa." }], "x"), "Uma chávena de café numa mesa.");
  assert.equal(altTextFromParts([{ text: "pensamento", thought: true }], "Pão quente"), "Imagem: Pão quente");
  assert.ok(altTextFromParts([{ text: "a".repeat(400) }], "x").length <= ALT_TEXT_MAX);
});
