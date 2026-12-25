// Social · esperas, repetições e progresso (maqueta aprovada a 14/12/2026).
// Antes: a mesma frase aos 5 s e aos 50 s; erro sem «Tentar outra vez» nem tentativas; imagem só com um aviso
// que desaparecia; o tempo de cada geração não ficava guardado.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BUSY_WAITS_MS, isAiBusy, withAiRetry } from "../server/services/social-media-logic.ts";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const fake = () => { let t = 0; return { now: () => t, sleep: async (ms: number) => { t += ms; } }; };

test("o erro diz quantas tentativas o servidor fez (2 se repetiu, 1 se não)", async () => {
  const busy = Object.assign(new Error("UNAVAILABLE"), { status: 503 });
  await assert.rejects(withAiRetry(async () => { throw busy; }, { budgetMs: 60_000, ...fake() }), (e: any) => e.aiAttempts === 2);
  const bad = Object.assign(new Error("invalid argument"), { status: 400 });
  await assert.rejects(withAiRetry(async () => { throw bad; }, { budgetMs: 60_000, ...fake() }), (e: any) => e.aiAttempts === 1);
  const ok = await withAiRetry(async () => "texto", { budgetMs: 60_000, ...fake() });
  assert.deepEqual(ok, { value: "texto", attempts: 1 });
});

test("Google sem capacidade (429): espera cada vez mais e tenta 4 vezes, sem passar do tempo do pedido", async () => {
  const cheia = Object.assign(new Error('{"error":{"code":429,"status":"RESOURCE_EXHAUSTED"}}'), { status: 429 });
  let t = 0, n = 0; const esperas: number[] = [];
  const relogio = { now: () => t, sleep: async (ms: number) => { esperas.push(ms); t += ms; } };
  const r = await withAiRetry(async () => { t += 2000; if (++n < 4) throw cheia; return "imagem"; }, relogio);
  assert.deepEqual([r.value, r.attempts], ["imagem", 4]);
  esperas.forEach((ms, i) => assert.ok(ms >= BUSY_WAITS_MS[i] && ms <= BUSY_WAITS_MS[i] * 1.2, `espera ${i + 1}: ${ms}`));
  t = 0; n = 0;
  await assert.rejects(withAiRetry(async () => { n++; t += 2000; throw cheia; }, relogio), (e: any) => e.aiAttempts === 4);
  assert.ok(n === 4 && t < 50_000);
  assert.deepEqual([isAiBusy(cheia), isAiBusy(new Error("RESOURCE_EXHAUSTED")), isAiBusy({ status: 503 }), isAiBusy(null)], [true, true, false, false]);
});

test("a resposta de erro leva as tentativas e cada geração guarda quanto demorou", () => {
  const route = read("server/routes/social.ts");
  assert.match(route, /attempts: Number\(error\?\.aiAttempts\) \|\| 1,\n\s*\.\.\.extra/);
  for (const kind of ["platforms, media: savedMedia", "source: { reviewId", "altText, network", "draftsId, model, usage, ms", "model, usage, ms: Date.now() - started })"]) {
    assert.ok(route.includes(kind), `sem o tempo guardado junto de «${kind}»`);
  }
});

test("ecrã: segundos reais, barra sem percentagem, aviso aos 25 s e «Tentar outra vez»", () => {
  const page = read("components/SocialPage.tsx");
  const waiting = read("components/SocialWaiting.tsx");
  assert.match(waiting, /export const SLOW_AFTER_S = 25;/);
  assert.match(waiting, /motion-reduce:animate-none/, "barra parada para quem pediu menos movimento");
  assert.match(waiting, /t\('Tentar outra vez', 'Try again', 'Intentar de nuevo'\)/);
  assert.match(waiting, /A app já tentou \$\{attempts\} vezes\./);
  assert.match(page, /generateSeconds >= SLOW_AFTER_S/);
  assert.match(page, /<SocialRetryError message=\{error\.message\} attempts=\{error\.attempts\} onRetry=\{\(\) => \{ retryFocus\.current = true; void generate\(\); \}\}/);
  assert.match(page, /<SocialRetryError message=\{imageErrors\[tab\]\.message\} attempts=\{imageErrors\[tab\]\.attempts\} onRetry=\{\(\) => \{ retryFocus\.current = true; void makeImage\(\); \}\}/);
  assert.match(page, /if \(typeof data\?\.attempts === 'number'\) err\.attempts = data\.attempts;/);
  assert.doesNotMatch(page, /notifyError\(e\?\.message \|\| t\('Não foi possível gerar a imagem\./, "a falha da imagem já não é só um aviso que desaparece");
});

// Revisão do PR #151.
test("o erro de imagem de um post não passa para outro post", () => {
  const page = read("components/SocialPage.tsx");
  const open = page.slice(page.indexOf("const openItem"), page.indexOf("const openItem") + 400);
  assert.match(open, /setImageErrors\(\{\}\)/);
  assert.match(page, /onClick=\{\(\) => \{ setCurrent\(null\); setError\(null\); setImageErrors\(\{\}\);/);
});

test("leitor de ecrã: os segundos não são lidos a cada segundo; o aviso dos 25 s é anunciado; o foco não se perde", () => {
  const page = read("components/SocialPage.tsx");
  assert.match(page, /<span role="status">\{t\('A criar a imagem…'/);
  assert.doesNotMatch(page, /role="status"[^>]*>[^<]*\{imageSeconds\}/);
  assert.match(page, /<div role="status">\s*\{generateSeconds >= SLOW_AFTER_S/);
  assert.match(page, /\(busy === 'generate' \? generateStatusRef\.current : imageStatusRef\.current\)\?\.focus\(\)/);
});

test("o aviso dos 25 s não promete uma segunda tentativa que pode não acontecer", () => {
  const page = read("components/SocialPage.tsx");
  assert.doesNotMatch(page, /a app tenta outra vez sozinha/);
});

// «Imagem que falha a guardar não conta»: provado a correr a rota em tests/social-api.test.ts.
test("repetir diz que custa 1 geração", () => {
  assert.match(read("components/SocialWaiting.tsx"), /t\('Tentar outra vez', 'Try again', 'Intentar de nuevo'\)\} · \{t\('1 geração'/);
});
