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
  assert.equal(enforceHashtags("Venha #hoje!\n\n#a #b", 0).text, "Venha hoje!");
  assert.equal(enforceHashtags("Visite www.x.pt/#menu e o café #1", 5).text, "Visite www.x.pt/#menu e o café #1", "âncora de link não é hashtag");
  assert.equal(enforceHashtags("O nosso #1 em Lisboa\n\n#lisboa #a #b", 1).text, "O nosso #1 em Lisboa\n\n#lisboa", "«#1» não é hashtag");
  assert.equal(enforceHashtags("Obrigado pela visita! 😊 #lisboa #nata", 0).text, "Obrigado pela visita! 😊", "hashtags no fim da linha saem inteiras");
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

// Revisor de PR (#132): a limpeza apagava palavras da frase e partes de links, e mexia no resto do texto.
test("limpeza só mexe nas hashtags: palavras, links, pontuação e indentação ficam", () => {
  assert.equal(enforceHashtags("Prove o #pasteldenata com #cafe em #Lisboa hoje.", 2).text, "Prove o #pasteldenata com #cafe em Lisboa hoje.");
  assert.equal(enforceHashtags("Venha provar o nosso #pasteldenata acabado de sair! Reserve em https://x.pt/#reservas", 0).text,
    "Venha provar o nosso pasteldenata acabado de sair! Reserve em https://x.pt/#reservas");
  assert.equal(enforceHashtags("Bienvenue ! Venez goûter nos croissants ?\n    - item  indentado\n\n#a #b #c", 2).text,
    "Bienvenue ! Venez goûter nos croissants ?\n    - item  indentado\n\n#a #b");
  assert.equal(enforceHashtags("Texto\n\n#a #b\n#c #d", 2).text, "Texto\n\n#a #b");
  assert.equal(enforceHashtags("Visite x.pt/#menu ou escreva para a@b.pt #lisboa", 5).text, "Visite x.pt/#menu ou escreva para a@b.pt #lisboa");
  assert.deepEqual(hashtagsOf("#cafe\u0301zinho #ok"), ["cafe\u0301zinho", "ok"], "acento combinado faz parte da hashtag");
});

test("hashtags do perfil: têm prioridade, mas o máximo da rede ganha; o pedido diz isso à IA", () => {
  const seven = ["lisboa", "pastelaria", "nata", "doces", "cafe", "portugal", "algarve"];
  const out = enforceHashtags("Bom dia\n\n#extra " + seven.map((t) => "#" + t).join(" "), 5, seven);
  assert.deepEqual(hashtagsOf(out.text), ["lisboa", "pastelaria", "nata", "doces", "cafe"], "a da IA sai primeiro");
  const p = buildDraftsPrompt({ idea: "Pastel de nata", tone: "warm", language: "pt-PT" }, { hashtags: "#lisboa" } as any);
  assert.match(p, /Put these hashtags first .* within each network's maximum: #lisboa/);
  assert.doesNotMatch(p, /Always include these hashtags/);
});

test("Agência: o perfil base não recebe as palavras-chave de um cliente", () => {
  const src = readFileSync(new URL("../server/routes/social.ts", import.meta.url), "utf8");
  const fn = src.slice(src.indexOf("async function seoContext"), src.indexOf("async function ownedEstablishments"));
  assert.match(fn, /if \(establishmentId === null && isAgencyUser\(user\)\) return null;/);
  assert.match(fn, /eq\(establishments\.userId, user\.id\)/);
});

// Revisor de PR (#132, 2.ª volta): hashtags no fim da linha sem pontuação antes ficavam como palavras
// soltas («#lisboa cafe bolo») e linhas que ficavam vazias deixavam linhas em branco a mais.
test("fim da linha: sequência de hashtags sai inteira, também sem pontuação antes", () => {
  const cases: [string, number, string][] = [
    ["Obrigado a todos #lisboa #cafe #bolo", 1, "Obrigado a todos #lisboa"],
    ["Email: reservas@casa.pt #lisboa #porto #faro", 1, "Email: reservas@casa.pt #lisboa"],
    ["Hoje há fado 🎶 no #BairroAlto 🇵🇹 #fado #lisboa #musica", 2, "Hoje há fado 🎶 no #BairroAlto 🇵🇹 #fado"],
    ["Ótimo dia 👍🏽 #lisboa #cafe", 1, "Ótimo dia 👍🏽 #lisboa"],
    ["Texto: #a #b #c", 1, "Texto: #a"],
    ["Preço 5€ #a #b #c", 1, "Preço 5€ #a"],
    ["Texto\n\n#a, #b, #c, #d", 1, "Texto\n\n#a"],
    ["Venha connosco em #Lisboa", 0, "Venha connosco em Lisboa"],
    ["Linha\n\n#a #b\n\n#c #d\n\nPS: até já", 2, "Linha\n\n#a #b\n\nPS: até já"],
    ["Um\n\n\nDois #a #b", 1, "Um\n\n\nDois #a"],
    ["Visite menu#pratos e #lisboa", 0, "Visite menu#pratos e lisboa"],
    // 3.ª volta do revisor
    ["Reserve em casa.pt/#reservas #lisboa #cafe #bolo", 1, "Reserve em casa.pt/#reservas #lisboa"],
    ["Visite menu#pratos #a #b", 1, "Visite menu#pratos #a"],
    ["Texto#a #b #c", 1, "Texto#a #b"],
    ["Texto #a#b #c #d", 1, "Texto #a#b"],
    ["Texto #a.#b #c", 1, "Texto #a.#b c"],
    ["#a #b\n\nTexto", 0, "Texto"],
    ["Olá\r\n\r\n#a #b", 0, "Olá"],
  ];
  for (const [input, max, expected] of cases) assert.equal(enforceHashtags(input, max).text, expected, input);
});

test("Agência: a guarda do perfil base vem antes de ler a base de dados", async () => {
  const src = readFileSync(new URL("../server/routes/social.ts", import.meta.url), "utf8");
  const fn = src.slice(src.indexOf("async function seoContext"), src.indexOf("async function ownedEstablishments"));
  // A guarda vem antes de qualquer leitura da base de dados.
  assert.ok(fn.indexOf("isAgencyUser(user)) return null") < fn.indexOf("db.select"));
});
