// Redes sociais completas na app (maqueta 3, aprovada a 23/12/2026): fotografias, vídeos, carrossel e vídeo com IA.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { definirLingua } from "../mobile/src/lib/i18n-core.ts";
import { comAvisoDeDeslizar, falhouLogo, modosDe, REDES, type Geracao, type Uso } from "../mobile/src/lib/social.ts";
import { corteAoCentro, erroDoConjunto, erroDoFicheiro, FOTO_NA_REDE, LIMITES, minutos, tipoDe } from "../mobile/src/lib/social-media.ts";
import { withSwipeHint } from "../shared/social-carousel.ts";
import { centeredCrop, MEDIA_LIMITS, NETWORK_MEDIA, normalizeMediaType, validateMediaSet, type MediaPlatform } from "../shared/social-media.ts";
import { VIDEO_NETWORKS } from "../shared/social-video.ts";
import { SOCIAL_PLATFORMS } from "../server/services/social-logic.ts";

definirLingua("pt");
const ler = (f: string) => readFileSync(new URL(`../mobile/${f}`, import.meta.url), "utf8");

test("limites, formatos, cortes e aviso de deslizar iguais aos do site", () => {
  assert.deepEqual([LIMITES.fotoBytes, LIMITES.videoBytes, LIMITES.videoSegundos, LIMITES.fotos, LIMITES.dias],
    [MEDIA_LIMITS.photoMaxBytes, MEDIA_LIMITS.videoMaxBytes, MEDIA_LIMITS.videoMaxSeconds, MEDIA_LIMITS.maxPhotos, MEDIA_LIMITS.retentionDays]);
  for (const r of Object.keys(NETWORK_MEDIA) as MediaPlatform[]) assert.equal(FOTO_NA_REDE[r], NETWORK_MEDIA[r].photo, r);
  for (const [w, h] of [[4032, 3024], [1080, 1920], [777, 333]]) for (const r of ["1:1", "4:5", "16:9", "9:16"]) {
    const c = corteAoCentro(w, h, r), s = centeredCrop(w, h, r);
    assert.deepEqual([c.originX, c.originY, c.width, c.height], [s.left, s.top, s.width, s.height], `${w}x${h} ${r}`);
  }
  for (const l of ["pt-PT", "pt-BR", "en", "es", "fr", "de", "it"]) for (const x of ["Olá", "Olá\n\n#natas #belem", "Já tem ➜"]) assert.equal(comAvisoDeDeslizar(x, l), withSwipeHint(x, l));
  assert.deepEqual(REDES.map((r) => r.valor).sort(), [...SOCIAL_PLATFORMS].sort());
});

test("o que se pode juntar a uma publicação: como no site", () => {
  for (const [nome, tipo] of [["a.HEIC", ""], ["b.jpg", "image/jpeg"], ["c.mov", "video/quicktime"], ["d.m4v", null]] as const) assert.equal(tipoDe(nome, tipo), normalizeMediaType(nome, tipo || ""), nome);
  assert.equal(tipoDe("e.gif", "image/gif"), null);
  const f = "image/jpeg", v = "video/mp4";
  for (const c of [[f], [v], Array(10).fill(f), Array(11).fill(f), [v, v], [f, v]]) assert.equal(!erroDoConjunto(c), validateMediaSet(c.map((type: string) => ({ type }))).ok, c.join());
  assert.match(erroDoConjunto([null])!, /não pode ser usado/);
  assert.equal(erroDoFicheiro({ especie: "foto", bytes: 1000 }), null);
  assert.ok(erroDoFicheiro({ especie: "foto", bytes: LIMITES.fotoBytes + 1 }));
  assert.ok(erroDoFicheiro({ especie: "video", bytes: 1000, segundos: 181 }));
  assert.ok(erroDoFicheiro({ especie: "video", bytes: 0 }));
  assert.equal(minutos(75), "1:15");
});

test("carrossel só no Instagram, vídeo só nas três redes, e nenhum com ficheiros enviados", () => {
  const uso = { used: 0, limit: 60, remaining: 60, periodStart: "", carousel: true, video: { enabled: true, allowed: true, cap: 4, remaining: 4, cost: 5 } } as Uso;
  const g = { id: 1, idea: "Natas às 8h", drafts: REDES.map((r) => ({ platform: r.valor, imagePrompt: "x" })) } as unknown as Geracao;
  assert.deepEqual(modosDe(g, "instagram", uso), ["imagem", "carrossel", "video"]);
  for (const r of REDES) assert.equal(modosDe(g, r.valor, uso).includes("video"), (VIDEO_NETWORKS as readonly string[]).includes(r.valor), r.valor);
  assert.deepEqual(modosDe({ ...g, media: [{ objectName: "a", type: "image/jpeg", name: "a.jpg" }] }, "instagram", uso), ["imagem"]);
  assert.deepEqual(modosDe(g, "instagram", null), ["imagem"], "sem contadores, só a imagem");
  assert.deepEqual(modosDe(g, "instagram", { ...uso, video: { ...uso.video!, enabled: false } }), ["imagem", "carrossel"]);
});

test("privacidade: a fotografia é refeita antes de sair (perde o sítio onde foi tirada) e a app não pede acesso à galeria", () => {
  const fotos = ler("src/components/fotos-videos.tsx");
  assert.ok(fotos.indexOf("await prepararFoto(") < fotos.indexOf("'/social/media/upload-url'"));
  assert.doesNotMatch(fotos, /requestMediaLibraryPermissions|exif: true/);
  const { android, plugins } = JSON.parse(ler("app.json")).expo;
  for (const p of ["READ_MEDIA_IMAGES", "READ_MEDIA_VIDEO", "RECORD_AUDIO", "SYSTEM_ALERT_WINDOW"]) assert.ok(android.blockedPermissions.includes(`android.permission.${p}`), p);
  assert.equal(plugins.find((p: any) => p[0] === "expo-image-picker")[1].photosPermission, false);
  for (const l of ["pt", "en", "es"]) {
    const { ios } = JSON.parse(ler(`locales/${l}.json`));
    assert.ok(ios.NSCameraUsageDescription && ios.NSMicrophoneUsageDescription, l);
  }
});

test("vídeo e partilha: sem resposta não se oferece pagar outra vez; escondido, cala-se; só segue a imagem que se vê", () => {
  const video = ler("src/components/video-ia.tsx");
  assert.ok(video.indexOf("if (semResposta) return") < video.indexOf("Criar vídeo ·"));
  assert.match(video, /catch \{ if \(aberto\.current\) setSemResposta\(true\); return null; \}/);
  assert.match(ler("src/components/pecas.tsx"), /if \(!visivel\) leitor\.pause\(\)/);
  assert.match(ler("src/components/carrossel.tsx"), /atual: indice \}/);
  assert.match(ler("src/app/social/[id].tsx"), /desativado=\{semImagem\}/);
  assert.deepEqual([falhouLogo(1000, 3000), falhouLogo(1000, 16 * 60_000)], [true, false], "à segunda expiração volta a renovar");
  assert.match(video, /perdido === trabalho\.id/, "o erro de um vídeo não tapa o seguinte");
});
