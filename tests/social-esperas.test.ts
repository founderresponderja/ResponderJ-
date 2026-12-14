// Social · esperas, repetições e progresso (maqueta aprovada a 14/12/2026).
// Antes: a mesma frase aos 5 s e aos 50 s; erro sem «Tentar outra vez» nem tentativas; imagem só com um aviso
// que desaparecia; o tempo de cada geração não ficava guardado.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { withAiRetry } from "../server/services/social-media-logic.ts";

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
  assert.match(page, /<SocialRetryError message=\{error\.message\} attempts=\{error\.attempts\} onRetry=\{generate\}/);
  assert.match(page, /<SocialRetryError message=\{imageErrors\[tab\]\.message\} attempts=\{imageErrors\[tab\]\.attempts\} onRetry=\{makeImage\}/);
  assert.match(page, /if \(typeof data\?\.attempts === 'number'\) err\.attempts = data\.attempts;/);
  assert.doesNotMatch(page, /notifyError\(e\?\.message \|\| t\('Não foi possível gerar a imagem\./, "a falha da imagem já não é só um aviso que desaparece");
});
