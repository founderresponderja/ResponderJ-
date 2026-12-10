// Social · telemóvel: dois botões visíveis para enviar fotos e vídeos (maqueta aprovada pelo Luís
// a 10/12/2026). Antes só havia uma frase que não parecia botão e não dizia que dava para
// escolher ficheiros.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../components/SocialMediaPicker.tsx", import.meta.url), "utf8");

test("telemóvel: botão «Carregar fotos ou vídeos» abre o campo de ficheiros (galeria e ficheiros)", () => {
  assert.match(src, /'Carregar fotos ou vídeos', 'Upload photos or videos', 'Subir fotos o vídeos'/);
  assert.match(src, /onClick=\{\(\) => input\.current\?\.click\(\)\}[\s\S]{0,400}Carregar fotos ou vídeos/);
});

test("telemóvel: botão «Tirar foto ou gravar vídeo» abre a câmara", () => {
  assert.match(src, /'Tirar foto ou gravar vídeo', 'Take a photo or record a video', 'Hacer una foto o grabar un vídeo'/);
  assert.match(src, /ref=\{camera\}[^>]*capture="environment"/);
  assert.match(src, /onClick=\{\(\) => camera\.current\?\.click\(\)\}/);
});

test("os dois botões só aparecem no telemóvel, com 48 px de altura, e o computador fica igual", () => {
  const mobile = src.match(/<div className="sm:hidden[^"]*"[\s\S]*?<\/div>/)?.[0] ?? "";
  assert.ok(mobile.includes("Carregar fotos ou vídeos") && mobile.includes("Tirar foto ou gravar vídeo"));
  assert.equal((mobile.match(/min-h-\[48px\]/g) || []).length, 2);
  assert.match(src, /escolha do computador/);
  assert.doesNotMatch(src, /Tirar foto, gravar vídeo ou escolher da galeria/);
});
