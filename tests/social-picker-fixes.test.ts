// Social · duas correções pedidas pelo Luís a 10/12/2026:
// 1. No telemóvel (Android) não havia forma de escolher um ficheiro: o «accept» só com tipos de
//    imagem e vídeo faz o Chrome abrir o seletor de fotos do sistema, sem «Ficheiros».
// 2. Em «Escolher» as 5 redes vinham todas marcadas; devem vir todas por marcar.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mediaInputAccept } from "../shared/social-media.ts";

test("ecrã tátil: o campo de ficheiro não restringe tipos (aparece «Ficheiros» além da câmara e da galeria)", () => {
  assert.equal(mediaInputAccept(true), undefined);
});

test("computador: o campo de ficheiro continua a filtrar fotos e vídeos aceites", () => {
  const accept = mediaInputAccept(false) ?? "";
  for (const t of ["image/jpeg", "image/png", "image/webp", "image/heic", "video/mp4", "video/quicktime", ".heic", ".mov"]) {
    assert.ok(accept.split(",").includes(t), `falta ${t}`);
  }
});

test("o campo de ficheiro usa mediaInputAccept e não um «accept» fixo", () => {
  const src = readFileSync(new URL("../components/SocialMediaPicker.tsx", import.meta.url), "utf8");
  // O campo da galeria/ficheiros (ref={input}); o da câmara (ref={camera}) pode filtrar, porque só abre a câmara.
  assert.match(src, /ref=\{input\}[^>]*accept=\{mediaInputAccept\(coarsePointer\)\}/);
});

test("«Escolher» começa sem nenhuma rede marcada", () => {
  const src = readFileSync(new URL("../components/SocialPage.tsx", import.meta.url), "utf8");
  assert.match(src, /const \[chosen, setChosen\] = useState<Platform\[\]>\(\[\]\)/);
});

test("ficheiro não aceite no conjunto (ex.: PDF escolhido em «Ficheiros» no telemóvel): a mensagem diz qual é e que formatos servem", async () => {
  const { validateMediaSet } = await import("../shared/social-media.ts");
  const r = validateMediaSet([{ name: "foto.jpg", type: "image/jpeg" }, { name: "fatura.pdf", type: "application/pdf" }]);
  assert.equal(r.ok, false);
  assert.equal(r.ok === false && r.error, "«fatura.pdf» não pode ser usado. Envie fotos JPG, PNG, HEIC ou WebP, ou vídeos MP4 ou MOV.");
});
