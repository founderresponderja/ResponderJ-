// Preços com o vídeo com IA (maqueta aprovada a 14/12/2026).
// Antes: a página «Planos» não falava do vídeo e só tinha a lista em português; a página inicial não falava das redes sociais.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PLANS, PLAN_KEYS } from "../shared/plans.ts";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("a lista de cada plano bate com os limites reais, em PT/EN/ES", () => {
  for (const key of PLAN_KEYS) {
    const p = PLANS[key];
    for (const [lang, bullets, videoWord] of [["pt", p.marketing.bullets, "vídeos com IA"], ["en", p.marketing.en.bullets, "AI videos"], ["es", p.marketing.es.bullets, "vídeos con IA"]] as const) {
      assert.ok(bullets.some((b) => b.startsWith(`${p.monthlyResponses} `)), `${key}/${lang}: respostas`);
      const geracoes = bullets.some((b) => b.startsWith(`${p.monthlySocialGenerations} `));
      assert.equal(geracoes, p.monthlySocialGenerations > 0, `${key}/${lang}: gerações`); // RJ-13.7: o Gratuito não tem
      const video = bullets.find((b) => b.includes(videoWord));
      if (p.socialVideosPerMonth > 0) assert.ok(video?.startsWith(`${p.socialVideosPerMonth} `), `${key}/${lang}: vídeos`);
      else assert.equal(video, undefined, `${key}/${lang}: sem vídeo`);
      assert.equal(bullets.length, p.marketing.bullets.length, `${key}/${lang}: mesma lista nas três línguas`);
    }
    assert.notDeepEqual(p.marketing.es.bullets, p.marketing.bullets, `${key}: ES diferente de PT`);
  }
});

test("página «Planos»: lista na língua da app e nota do vídeo a partir de VIDEO_LIMITS", () => {
  const page = read("components/PricingPage.tsx");
  assert.match(page, /const plans = plansFor\(useLang\(\)\);/);
  assert.match(page, /lang === 'en' \? m\.en : lang === 'es' \? m\.es : m/);
  assert.match(page, /VIDEO_LIMITS\.totalSeconds/);
  assert.match(page, /Cada vídeo gasta \$\{VIDEO_LIMITS\.cost\} das gerações do mês; um vídeo que falha não gasta nada\./);
});

test("página inicial: gerações e vídeos de shared/plans.ts, traduzidos", () => {
  const section = read("components/PricingSection.tsx");
  assert.match(section, /socialGenerations: PLANS\[id\]\.monthlySocialGenerations, videos: PLANS\[id\]\.socialVideosPerMonth/);
  assert.match(section, /\{plan\.videos > 0 && \(/);
  const tr = read("utils/translations.ts");
  for (const s of ["gerações para redes sociais/mês", "social media generations/month", "generaciones para redes sociales/mes", "vídeos com IA/mês (cerca de 15 s)", "AI videos/month (about 15 s)", "vídeos con IA/mes (unos 15 s)"]) assert.ok(tr.includes(s), s);
});

// Revisão do PR #153: o «15 s» das listas está escrito à mão; se a duração do vídeo mudar, este teste avisa.
test("a duração escrita nas listas é a de VIDEO_LIMITS", async () => {
  const { VIDEO_LIMITS } = await import("../shared/social-video.ts");
  const s = `${VIDEO_LIMITS.totalSeconds} s`;
  for (const key of PLAN_KEYS) {
    const p = PLANS[key];
    for (const b of [...p.marketing.bullets, ...p.marketing.en.bullets, ...p.marketing.es.bullets]) {
      if (/vídeos? (com|con) IA|AI videos/.test(b)) assert.ok(b.includes(s), `${key}: «${b}» devia dizer ${s}`);
    }
  }
  const tr = read("utils/translations.ts");
  for (const m of tr.matchAll(/aiVideos: "([^"]+)"/g)) assert.ok(m[1].includes(s), m[1]);
});
