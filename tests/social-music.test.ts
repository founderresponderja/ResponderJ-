// Música sugerida (maqueta e decisões do Luís a 08/12/2026): só estilos e palavras de pesquisa, sem nomes
// de canções; Instagram, TikTok e Facebook; vem na mesma geração dos textos.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MUSIC_PLATFORMS, musicPromptLine, parseMusic } from "../server/services/social-music.ts";
import { buildDraftsPrompt, draftsResponseSchema, parseDraftsResponse } from "../server/services/social-logic.ts";

test("só Instagram, TikTok e Facebook; o pedido proíbe títulos e artistas", () => {
  assert.deepEqual([...MUSIC_PLATFORMS], ["instagram", "tiktok", "facebook"]);
  assert.match(musicPromptLine("European Portuguese (Portugal)"), /NEVER song titles, artist names, band names or lyrics/);
  assert.match(buildDraftsPrompt({ idea: "Pastel", tone: "warm", language: "pt-PT", platforms: ["instagram"] }), /music: exactly 3 soundtrack suggestions/);
  assert.doesNotMatch(buildDraftsPrompt({ idea: "Pastel", tone: "warm", language: "pt-PT", platforms: ["linkedin", "twitter"] }), /soundtrack/, "sem redes de vídeo, sem música");
  const schema = draftsResponseSchema(["instagram", "linkedin", "facebook"]);
  assert.ok(schema.properties.instagram.required.includes("music"));
  assert.ok(schema.properties.facebook.properties.music);
  assert.equal(schema.properties.linkedin.properties.music, undefined);
});

test("leitura: no máximo 3, limpa aspas e tamanhos, ignora incompletas e outras redes", () => {
  const raw = [
    { style: "«Acústico calmo, guitarra»", tempo: "~90 BPM", use: "Para bastidores.", search: "acoustic morning" },
    { style: "Fado instrumental", tempo: "lento", use: "", search: "" },
    { style: "Jazz de café", search: "coffee shop jazz" },
    { style: "x".repeat(200), search: "y" },
    { style: "Quinto", search: "quinto" },
  ];
  const m = parseMusic("instagram", raw);
  assert.equal(m.length, 3);
  assert.equal(m[0].style, "Acústico calmo, guitarra");
  assert.equal(m[1].search, "coffee shop jazz", "sem pesquisa não conta");
  assert.ok(m[2].style.length <= 80);
  assert.deepEqual(parseMusic("linkedin", raw), []);
  assert.deepEqual(parseMusic("tiktok", "não é lista"), []);
});

test("rascunhos: a música chega ao Instagram e não ao LinkedIn", () => {
  const d = parseDraftsResponse(JSON.stringify({
    instagram: { content: "Olá", imagePrompt: "x", music: [{ style: "Jazz", search: "jazz cafe" }] },
    linkedin: { content: "Olá", imagePrompt: "x", music: [{ style: "Jazz", search: "jazz cafe" }] },
  }), ["instagram", "linkedin"]);
  assert.ok(d.ok);
  if (d.ok) {
    assert.deepEqual(d.value[0].music, [{ style: "Jazz", tempo: "", use: "", search: "jazz cafe" }]);
    assert.equal(d.value[1].music, undefined);
  }
});

test("ecrã: caixa por baixo do texto, copiar a pesquisa, aviso da biblioteca comercial", () => {
  const box = readFileSync(new URL("../components/SocialMusicBox.tsx", import.meta.url), "utf8");
  assert.match(box, /navigator\.clipboard\.writeText\(text\)/);
  assert.match(box, /As contas de empresa só podem usar a biblioteca comercial/);
  assert.match(readFileSync(new URL("../components/SocialPage.tsx", import.meta.url), "utf8"), /<SocialMusicBox platform=\{draft\.platform\}/);
});
