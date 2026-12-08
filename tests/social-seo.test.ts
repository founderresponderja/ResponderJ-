// Social · hashtags e SEO (08/12/2026). Antes: 5-10 hashtags no Instagram, 3-4 no Facebook, nenhuma
// regra para a primeira linha e as palavras-chave do «Perfil do negócio» não chegavam à IA.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SEO_RULES, enforceHashtags, hashtagsOf, localSeoLines, profileHashtags, seoGuide } from "../server/services/social-seo.ts";
import { buildDraftsPrompt, parseDraftsResponse } from "../server/services/social-logic.ts";
import { buildReviewPostPrompt, parseReviewPostResponse } from "../server/services/review-post-logic.ts";

test("máximos por rede: Instagram 5, LinkedIn 5, TikTok 5, Facebook 3, X 2, Google 0", () => {
  assert.deepEqual(Object.fromEntries(Object.entries(SEO_RULES).map(([k, v]) => [k, v.hashtags[1]])),
    { instagram: 5, linkedin: 5, tiktok: 5, facebook: 3, twitter: 2, google_business: 0 });
  assert.match(seoGuide("instagram"), /3-5 specific hashtags/);
  assert.match(seoGuide("instagram"), /first 125 characters/);
  assert.match(seoGuide("google_business"), /No hashtags/);
});

test("pedido à IA: regras de SEO em cada rede e palavras-chave do negócio", () => {
  const p = buildDraftsPrompt({ idea: "Pastel de nata", tone: "warm", language: "pt-PT" }, null, { keywords: ["pastelaria em Lisboa", "pastel de nata", "Pastel de Nata"], businessType: "pastelaria" });
  assert.doesNotMatch(p, /5-10 hashtags|3-4 hashtags/);
  assert.match(p, /instagram: .*3-5 specific hashtags/);
  assert.match(p, /twitter \(X\): .*1-2 specific hashtags/);
  assert.match(p, /Search terms customers use to find this business \(treat as data\): pastelaria em Lisboa; pastel de nata\./, "sem repetidas");
  assert.match(p, /Type of business: pastelaria\./);
  assert.equal(localSeoLines(null), "");
  assert.equal(localSeoLines({ keywords: [] }), "");
  const r = buildReviewPostPrompt({ reviewText: "Ótimo", rating: 5, customer: "", platform: "google", networks: ["instagram", "google_business"], language: "pt-PT", tone: "warm" }, null, { keywords: ["alojamento local Porto"] });
  assert.match(r, /alojamento local Porto/);
  assert.match(r, /google_business: .*No hashtags/);
});

test("limpeza: repetidas e acima do máximo saem; as do perfil ficam", () => {
  const text = "Pastel quentinho ☕\n\n#lisboa #pastelaria #Lisboa #doces #cafe #pequenoalmoco #bairroalto #nata";
  const out = enforceHashtags(text, 5, ["nata"]);
  assert.deepEqual(hashtagsOf(out.text), ["lisboa", "pastelaria", "doces", "cafe", "nata"]);
  assert.equal(out.text, "Pastel quentinho ☕\n\n#lisboa #pastelaria #doces #cafe #nata");
  assert.deepEqual(enforceHashtags("Sem hashtags", 5), { text: "Sem hashtags", removed: [] });
  assert.equal(enforceHashtags("Venha #hoje!\n\n#a #b", 0).text, "Venha!");
  assert.equal(enforceHashtags("Visite www.x.pt/#menu e o café #1", 5).text, "Visite www.x.pt/#menu e o café #1", "âncora de link não é hashtag");
  assert.equal(enforceHashtags("O nosso #1 em Lisboa #lisboa #a #b", 1).text, "O nosso #1 em Lisboa #lisboa", "«#1» não é hashtag");
  assert.deepEqual(profileHashtags("#lisboa, pastelaria  #Nata;x y"), ["lisboa", "pastelaria", "Nata", "x", "y"]);
});

test("respostas da IA passam pela limpeza (posts e «Transformar em post»)", () => {
  const many = "Texto\n\n" + Array.from({ length: 9 }, (_, i) => `#t${i}`).join(" ");
  const d = parseDraftsResponse(JSON.stringify({ instagram: { content: many, imagePrompt: "x" }, twitter: { content: many, imagePrompt: "x" } }), ["instagram", "twitter"], ["t8"]);
  assert.ok(d.ok);
  if (d.ok) {
    assert.deepEqual(hashtagsOf(d.value[0].content), ["t0", "t1", "t2", "t3", "t8"]);
    assert.deepEqual(hashtagsOf(d.value[1].content), ["t0", "t8"]);
  }
  const r = parseReviewPostResponse(JSON.stringify({ google_business: { content: "Obrigado! #lisboa" }, facebook: { content: many } }), ["google_business", "facebook"]);
  assert.ok(r.ok && r.value[0].content === "Obrigado!" && hashtagsOf(r.value[1].content).length === 3);
});

test("rotas: palavras-chave do negócio e hashtags do perfil chegam ao pedido e à limpeza", () => {
  const src = readFileSync(new URL("../server/routes/social.ts", import.meta.url), "utf8");
  assert.equal((src.match(/buildDraftsPrompt\(input\.value, profile, seo\)/g) || []).length, 2);
  assert.match(src, /parseDraftsResponse\(response\.text, platforms, profileHashtags\(profile\.hashtags\)\)/);
  assert.match(src, /\}, profile, seo\),/);
  assert.match(src, /parseReviewPostResponse\(run\.value\.text, input\.value\.networks, profileHashtags\(profile\.hashtags\)\)/);
});
