// Carrossel do Instagram (maqueta e decisões do Luís a 08/12/2026): 1 carrossel = 1 geração, imagens 4:5
// com texto curto e aviso de erros, só nos planos pagos Profissional e Agência.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PLANS } from "../shared/plans.ts";
import {
  CAROUSEL_LIMITS, buildCarouselImagePrompt, buildCarouselPlanPrompt, carouselAllowed, carouselPlanSchema, parseCarouselPlan, validateCarouselInput,
} from "../server/services/social-carousel-logic.ts";
import { carouselFileName, moveSlide, removeSlide, swipeHint, withSwipeHint } from "../shared/social-carousel.ts";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("só Profissional e Agência têm carrossel (Experimental e Essencial não)", () => {
  assert.equal(carouselAllowed({ subscriptionPlan: "trial" }), false);
  assert.equal(carouselAllowed({ subscriptionPlan: "starter" }), false);
  assert.equal(carouselAllowed({ selectedPlan: "regular" }), false);
  assert.equal(carouselAllowed({ subscriptionPlan: "pro" }), true);
  assert.equal(carouselAllowed({ subscriptionPlan: "agency" }), true);
  assert.equal(carouselAllowed({ subscriptionPlan: "trial", isAdmin: true }), true);
  assert.deepEqual(Object.values(PLANS).filter((p) => p.socialCarousel).map((p) => p.key), ["pro", "agency"]);
  assert.ok(PLANS.pro.marketing.bullets.includes("Carrossel do Instagram"));
  assert.ok(!PLANS.starter.marketing.bullets.includes("Carrossel do Instagram"));
});

test("validação: ideia, 2 a 10 imagens, língua", () => {
  assert.equal(validateCarouselInput({ idea: "Pastel de nata", slides: 5 }).ok, true);
  assert.equal(validateCarouselInput({ idea: "Pastel de nata", slides: 1 }).ok, false);
  assert.equal(validateCarouselInput({ idea: "Pastel de nata", slides: 11 }).ok, false);
  assert.equal(validateCarouselInput({ idea: "Pastel de nata", slides: 2.5 }).ok, false);
  assert.equal(validateCarouselInput({ idea: "ab", slides: 5 }).ok, false);
  assert.equal(validateCarouselInput({ idea: "Pastel de nata", slides: 5, language: "xx" }).ok, false);
  assert.equal(validateCarouselInput({ idea: "Pastel de nata", slides: 5, hint: "x".repeat(301) }).ok, false);
  const r = validateCarouselInput({ idea: "  Pastel   de nata ", slides: 3, language: "es", caption: "Hola" });
  assert.ok(r.ok && r.value.idea === "Pastel de nata" && r.value.language === "es");
});

test("plano: pede exatamente N imagens, estilo comum e texto curto na língua do post", () => {
  const p = buildCarouselPlanPrompt({ idea: "Pastel", caption: "", hint: "o forno", slides: 4, language: "pt-PT" });
  assert.match(p, /exactly 4 images/);
  assert.match(p, /same visual style/);
  assert.match(p, /European Portuguese/);
  assert.match(p, /o forno/);
  const schema = carouselPlanSchema(4);
  assert.equal(schema.properties.slides.minItems, 4);
  assert.equal(schema.properties.slides.maxItems, 4);
});

test("plano devolvido: exige o número pedido e limpa o texto da imagem", () => {
  const slide = (i: number) => ({ imagePrompt: `A pastry on marble ${i}`, overlayText: `«Fresco ${i}»`, description: `Pastel ${i}` });
  const ok = parseCarouselPlan("```json\n" + JSON.stringify({ style: "warm light", slides: [slide(1), slide(2), slide(3)] }) + "\n```", 3);
  assert.ok(ok.ok);
  if (ok.ok) {
    assert.equal(ok.value.slides.length, 3);
    assert.equal(ok.value.slides[0].overlayText, "Fresco 1");
  }
  assert.equal(parseCarouselPlan(JSON.stringify({ style: "x", slides: [slide(1)] }), 3).ok, false);
  assert.equal(parseCarouselPlan("sem json", 3).ok, false);
  const long = parseCarouselPlan(JSON.stringify({ style: "x", slides: [{ ...slide(1), overlayText: "a".repeat(80) }, slide(2)] }), 2);
  assert.ok(long.ok && long.value.slides[0].overlayText.length <= CAROUSEL_LIMITS.overlayMax);
});

test("imagem: 4:5, estilo comum e o texto exato a escrever", () => {
  const p = buildCarouselImagePrompt({ style: "warm morning light" }, { imagePrompt: "Dough on marble", overlayText: "Feito às 8h", description: "" }, 1, 5, "pt-PT");
  assert.match(p, /Image 2 of 5/);
  assert.match(p, /4:5/);
  assert.match(p, /warm morning light/);
  assert.match(p, /"Feito às 8h"/);
  assert.match(p, /correct spelling and accents/);
  assert.match(buildCarouselImagePrompt({ style: "" }, { imagePrompt: "Dough", overlayText: "", description: "" }, 0, 2, "en"), /Do not include any words/);
});

test("legenda: «Deslize para ver mais ➜» antes das hashtags, uma só vez", () => {
  const caption = "Há sabores que pedem calma.\n\n#pastelaria #lisboa";
  const once = withSwipeHint(caption, "pt-PT");
  assert.equal(once, "Há sabores que pedem calma.\n\nDeslize para ver mais ➜\n\n#pastelaria #lisboa");
  assert.equal(withSwipeHint(once, "pt-PT"), once);
  assert.equal(withSwipeHint("Sem hashtags", "es"), "Sem hashtags\n\nDeslice para ver más ➜");
  assert.equal(swipeHint("en"), "Swipe to see more ➜");
});

test("ordem: mover, retirar e nomes dos ficheiros do ZIP", () => {
  assert.deepEqual(moveSlide([0, 1, 2], 0, 1), [1, 0, 2]);
  assert.deepEqual(moveSlide([0, 1, 2], 0, -1), [0, 1, 2]);
  assert.deepEqual(moveSlide([0, 1, 2], 2, 1), [0, 1, 2]);
  assert.deepEqual(removeSlide([0, 1, 2], 1), [0, 2]);
  assert.deepEqual(removeSlide([4], 0), [4]);
  assert.equal(carouselFileName("pastel", 0, "png"), "pastel-01.png");
  assert.equal(carouselFileName("pastel", 9, "jpg"), "pastel-10.jpg");
});

test("servidor: plano conta 1 geração; imagens não contam mas têm limite por imagem; plano verificado", () => {
  const src = read("server/routes/social.ts");
  const plan = src.slice(src.indexOf('router.post("/carousel"'), src.indexOf('router.get("/carousel/:id"'));
  assert.ok(plan.indexOf("carouselAllowed(req.user)") < plan.indexOf("await guard(req, res)"), "plano antes de gastar");
  assert.equal((plan.match(/saveGeneration\(/g) || []).length, 1, "uma linha = uma geração");
  const image = src.slice(src.indexOf('router.post("/carousel/:id/slides/:index/image"'), src.indexOf("// ---- Vídeo com IA (Veo)"));
  assert.match(image, /carouselAllowed\(req\.user\)/);
  assert.doesNotMatch(image, /guard\(req, res\)|saveGeneration\(|db\.insert\(socialGenerations\)/, "as imagens do carrossel não gastam gerações");
  assert.match(image, /pool\.query\(RESERVE_IMAGE_SQL, \[row\.id, req\.user\.id, index, CAROUSEL_LIMITS\.attemptsPerSlide, carouselCallCap\(slides\.length\)\]\)/, "tentativa e teto do carrossel numa só instrução");
  assert.match(image, /loadCarousel\(req\.user\.id, req\.params\.id\)/, "só carrosséis da própria conta");
  assert.match(src, /carousel: carouselAllowed\(req\.user\)/);
});

test("ecrã: opção «Carrossel» no Instagram, aviso de erros no texto das imagens, PT/EN/ES", () => {
  const page = read("components/SocialPage.tsx");
  assert.match(page, /<SocialCarouselPanel /);
  assert.match(page, /t\('Carrossel', 'Carousel', 'Carrusel'\)/);
  const panel = read("components/SocialCarouselPanel.tsx");
  assert.match(panel, /A IA pode errar letras ou acentos no texto das imagens/);
  assert.match(panel, /Gerar carrossel · 1 geração/);
  assert.match(panel, /O carrossel do Instagram está nos planos Profissional e Agência/);
  assert.match(panel, /aria-roledescription/);
});

// Revisor de PR (#131): três falhas do painel.
test("painel: mudar de rascunho, sair e imagens à espera", () => {
  const panel = read("components/SocialCarouselPanel.tsx");
  const create = panel.slice(panel.indexOf("const create = async"), panel.indexOf("const redo ="));
  const afterPlan = create.slice(create.indexOf("await api('/api/social/carousel'"));
  assert.ok(afterPlan.indexOf("if (run.current !== token)") < afterPlan.indexOf("setSlides("), "rascunho mudou durante o plano: não toca no painel");
  assert.ok(afterPlan.indexOf("if (run.current !== token)") < afterPlan.indexOf("onCaption("), "nem na legenda do outro rascunho");
  assert.match(create, /onCreated\(forDrafts, data\.id\)/, "o carrossel liga-se ao rascunho onde foi pedido");
  assert.match(panel, /useEffect\(\(\) => \(\) => \{ run\.current \+= 1; \}, \[\]\);/, "ao sair, o ciclo das imagens para");
  assert.match(panel, /current\.status === 'waiting'/, "«Refazer» desligado nas imagens à espera");
  assert.match(read("components/SocialPage.tsx"), /c && c\.id === did \? \{ \.\.\.c, carouselId: cid \}/);
});

// Revisor de PR (#131, 2.ª volta): «Refazer (2 restantes)» numa imagem quando o carrossel já não tinha
// pedidos; o servidor recusava. Agora o servidor diz quantos restam ao carrossel e o painel mostra o menor.
test("tentativas restantes: o menor entre a imagem e o carrossel inteiro", async () => {
  const { carouselCallsLeft, carouselCallCap } = await import("../server/services/social-carousel-logic.ts");
  assert.equal(carouselCallsLeft(2, 6), 0);
  assert.equal(carouselCallsLeft(2, 4), 2);
  assert.equal(carouselCallsLeft(2, undefined), carouselCallCap(2));
  const src = read("server/routes/social.ts");
  const image = src.slice(src.indexOf('router.post("/carousel/:id/slides/:index/image"'), src.indexOf("// ---- Vídeo com IA (Veo)"));
  assert.match(image, /attemptsLeft: Math\.max\(0, CAROUSEL_LIMITS\.attemptsPerSlide - used\), callsLeft \}/);
  assert.match(image, /aiError\(res, "carousel image", error, \{ callsLeft: free \? callsLeft \+ 1 : callsLeft \}\)/);
  assert.match(image, /const now = \(await loadCarousel\(req\.user\.id, row\.id\)\)/, "recusa decidida com dados lidos de novo");
  assert.match(src, /callsLeft: carouselCallsLeft\(\(result\.slides \|\| \[\]\)\.length, result\.calls\)/);
  const panel = read("components/SocialCarouselPanel.tsx");
  assert.match(panel, /Math\.min\(s\.attemptsLeft, callsLeft \?\? s\.attemptsLeft\)/);
  assert.match(panel, /left\(current\) <= 0/);
});

test("IA sobrecarregada: insiste na mesma imagem 3 vezes; outro erro ou quem saiu, não", async () => {
  const { insistWhileBusy } = await import("../shared/social-carousel.ts");
  const corre = async (erros: string[], vivo = () => true) => {
    let n = 0;
    const r = await insistWhileBusy(async () => { const e = erros[n++]; if (e) throw new Error(e); return "ok"; }, (e: any) => e.message === "cheia", vivo).catch((e) => e.message);
    return [r, n];
  };
  assert.deepEqual(await corre(["cheia", "cheia"]), ["ok", 3]);
  assert.deepEqual(await corre(["cheia", "cheia", "cheia"]), ["cheia", 3]);
  assert.deepEqual(await corre(["outro"]), ["outro", 1]);
  assert.deepEqual(await corre(["cheia"], () => false), ["cheia", 1]);
});

test("a app insiste da mesma maneira (cópia igual à do site)", async () => {
  const { readFileSync } = await import("node:fs");
  const ler = (f: string) => { const c = readFileSync(new URL(`../${f}`, import.meta.url), "utf8"); return c.slice(c.indexOf("/** Vezes que o ecrã pede")); };
  assert.equal(ler("mobile/src/lib/social.ts"), ler("shared/social-carousel.ts"));
});
