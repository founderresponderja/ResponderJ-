// Defeitos vistos pelo Luís a 30/11 no separador TikTok: guião com «[Cena visual: …]» em vez de
// legenda, «do O meu negócio» / «#OMeuNegocio» e descrição da imagem em inglês.
import { test } from "node:test";
import assert from "node:assert/strict";
import { stripScriptDirections, buildDraftsPrompt, profileFromBusiness, profilePromptLines, parseDraftsResponse, draftsResponseSchema } from "../server/services/social-logic.ts";
import { realBusinessName, PLACEHOLDER_BUSINESS_NAME } from "../shared/business-name.ts";

const VISTO = `[Cena visual: Uma montagem divertida de uma pessoa stressada a organizar uma festa. Voz em off: "Os teus planos para a Passagem de Ano podem ser caóticos, mas o teu jantar não tem de o ser."] [Texto no ecrã: Caos vs. comida deliciosa. Escolhe sabiamente.] #PassagemDeAno #FoodTok`;

test("legenda do TikTok sem indicações de cena", () => {
  const out = stripScriptDirections("[Cena visual: prato a fumegar] A melhor francesinha de Leiria? Vem provar! 🔥 [Texto no ecrã: Só este sábado] #Leiria #FoodTok");
  assert.equal(out, "A melhor francesinha de Leiria? Vem provar! 🔥 #Leiria #FoodTok");
  assert.equal(stripScriptDirections("Voz em off: Já reservaste?\n#Natal"), "Já reservaste?\n#Natal");
  const caso = stripScriptDirections(VISTO);
  assert.ok(!/cena visual|voz em off|texto no ecr|\[|\]/i.test(caso), caso);
  assert.match(caso, /Passagem de Ano/);
});

test("o pedido ao modelo pede legenda (não guião) e descrição da imagem na língua do post", () => {
  const p = buildDraftsPrompt({ idea: "festa", tone: "humorous", language: "pt-PT" }, null);
  assert.match(p, /caption that goes under the video \(NOT a video script\)/);
  assert.ok(!/Visual scene, Voiceover/.test(p));
  assert.match(p, /imageDescription: the same image described .* in European Portuguese/);
  assert.ok(draftsResponseSchema().properties.tiktok.properties.imageDescription);
});

test("a resposta lida limpa o TikTok e traz a descrição em português", () => {
  const post = (content: string) => ({ content, imagePrompt: "A vibrant scene", imageDescription: "Uma cena vibrante." });
  const json = JSON.stringify({ linkedin: post("a"), twitter: post("b"), instagram: post("c"), facebook: post("d"), tiktok: post(VISTO) });
  const r = parseDraftsResponse(json);
  assert.ok(r.ok);
  const tiktok = (r as any).value.find((d: any) => d.platform === "tiktok");
  assert.ok(!/cena visual/i.test(tiktok.content));
  assert.equal(tiktok.imageDescription, "Uma cena vibrante.");
});

test("o nome provisório «O meu negócio» nunca vai para os textos", () => {
  assert.equal(realBusinessName(PLACEHOLDER_BUSINESS_NAME), undefined);
  assert.equal(realBusinessName("o meu NEGOCIO "), undefined);
  assert.equal(realBusinessName("Restaurante O Pátio"), "Restaurante O Pátio");
  assert.deepEqual(profileFromBusiness({ name: "O meu negócio" }), {});
  const lines = profilePromptLines({ displayName: "O meu negócio" });
  assert.ok(!lines.includes("O meu negócio"));
  assert.match(lines, /never invent one/);
  assert.match(profilePromptLines({ displayName: "O Pátio" }), /Business name to use: O Pátio\./);
});
