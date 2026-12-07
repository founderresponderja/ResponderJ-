// Social PR 1 · fotos e vídeos: limites, cortes por rede, objetos do armazenamento, assinatura dos
// endereços de leitura, configuração do bucket e o pedido à IA com multimédia.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createVerify, createHash, generateKeyPairSync } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  MEDIA_LIMITS, NETWORK_MEDIA, centeredCrop, cropFromView, isOwnedObject, mediaKind, normalizeMediaType, objectNameFor,
  outputSize, parseRatio, trimFor, uploadVideoSize, validateMediaFile, validateMediaSet, networksOverVideoLimit,
} from "../shared/social-media.ts";
import { allowedOrigins, bucketPolicy, mediaBucket, signedReadUrl } from "../server/services/social-media-store.ts";
import { buildDraftsPrompt, draftsResponseSchema, parseDraftsResponse, parseMediaDescription, validateGenerateInput } from "../server/services/social-logic.ts";
import { MEDIA_AI_BUDGET_MS } from "../server/services/social-media-logic.ts";

const MB = 1024 * 1024;
const UUID = "0f8fad5b-d9cb-469f-a165-70867728950e";

test("limites aprovados a 07/12/2026: 20 MB por foto, 3 min por vídeo, 500 MB de teto, 10 fotos ou 1 vídeo, 30 dias", () => {
  assert.equal(MEDIA_LIMITS.photoMaxBytes, 20 * MB);
  assert.equal(MEDIA_LIMITS.videoMaxSeconds, 180);
  assert.equal(MEDIA_LIMITS.videoMaxBytes, 500 * MB);
  assert.equal(MEDIA_LIMITS.maxPhotos, 10);
  assert.equal(MEDIA_LIMITS.maxVideos, 1);
  assert.equal(MEDIA_LIMITS.retentionDays, 30);
});

test("tipo pelo nome quando o browser não o dá (HEIC no Windows) e só fotos/vídeos aceites", () => {
  assert.equal(normalizeMediaType("IMG_2041.HEIC", ""), "image/heic");
  assert.equal(normalizeMediaType("jantar.mov", ""), "video/quicktime");
  assert.equal(mediaKind("image/png"), "photo");
  assert.equal(mediaKind("video/mp4"), "video");
  assert.equal(mediaKind("video/x-msvideo"), null);
  const avi = validateMediaFile({ name: "apresentacao.avi", type: "video/x-msvideo", size: 10 });
  assert.equal(avi.ok, false);
  assert.match((avi as any).error, /«apresentacao\.avi» não pode ser usado/);
});

test("tamanho e duração: mensagens com o valor e o limite", () => {
  assert.equal(validateMediaFile({ name: "a.jpg", type: "image/jpeg", size: 20 * MB }).ok, true);
  const big = validateMediaFile({ name: "a.jpg", type: "image/jpeg", size: 21 * MB });
  assert.match((big as any).error, /21 MB, mais do que os 20 MB/);
  const huge = validateMediaFile({ name: "v.mp4", type: "video/mp4", size: 1.2 * 1024 * MB });
  assert.match((huge as any).error, /1,2 GB, mais do que os 500 MB/);
  const long = validateMediaFile({ name: "v.mp4", type: "video/mp4", size: 10 * MB, durationSec: 200 });
  assert.match((long as any).error, /3 min 20 s, mais do que os 3 min/);
  assert.equal(validateMediaFile({ name: "v.mp4", type: "video/mp4", size: 10 * MB, durationSec: 180.3 }).ok, true);
  assert.equal(validateMediaFile({ name: "v.mp4", type: "video/mp4", size: 0 }).ok, false);
});

test("até 10 fotos ou 1 vídeo por post, sem misturar", () => {
  const photo = { name: "a.jpg", type: "image/jpeg" };
  const video = { name: "v.mp4", type: "video/mp4" };
  assert.equal(validateMediaSet(Array(10).fill(photo)).ok, true);
  assert.equal(validateMediaSet(Array(11).fill(photo)).ok, false);
  assert.equal(validateMediaSet([video]).ok, true);
  assert.equal(validateMediaSet([video, video]).ok, false);
  assert.equal(validateMediaSet([video, photo]).ok, false);
});

test("formato de cada rede igual ao da maqueta aprovada", () => {
  assert.deepEqual(Object.fromEntries(Object.entries(NETWORK_MEDIA).map(([k, v]) => [k, [v.photo, v.video]])), {
    linkedin: ["1:1", "1:1"], twitter: ["16:9", "16:9"], instagram: ["4:5", "9:16"], facebook: ["4:5", "4:5"], tiktok: ["9:16", "9:16"],
  });
});

test("corte automático: o maior retângulo centrado, com a proporção exata e medidas pares", () => {
  // Foto 4032 × 3024 (4:3) para o Instagram (4:5): altura toda, largura 2419 → 2418 (par).
  const c = centeredCrop(4032, 3024, "4:5");
  assert.equal(c.height, 3024);
  assert.ok(Math.abs(c.width / c.height - 0.8) < 0.001);
  assert.equal(c.width % 2, 0);
  assert.ok(Math.abs(c.left - (4032 - c.width) / 2) <= 2);
  // Vídeo vertical 1080 × 1920 para o X (16:9): largura toda.
  const x = centeredCrop(1080, 1920, "16:9");
  assert.equal(x.width, 1080);
  assert.ok(Math.abs(x.width / x.height - 16 / 9) < 0.01);
  assert.throws(() => parseRatio("0:1"));
});

test("corte ajustado: nunca sai da imagem, mantém a proporção e aproxima até 5×", () => {
  for (const view of [{ cx: 0, cy: 0, zoom: 1 }, { cx: 1, cy: 1, zoom: 3 }, { cx: 0.9, cy: 0.1, zoom: 99 }, { cx: NaN, cy: 2, zoom: 0 }]) {
    const c = cropFromView(4032, 3024, "9:16", view);
    assert.ok(c.left >= 0 && c.top >= 0 && c.left + c.width <= 4032 && c.top + c.height <= 3024, JSON.stringify({ view, c }));
    assert.ok(Math.abs(c.width / c.height - 9 / 16) < 0.01);
  }
  const base = centeredCrop(4032, 3024, "1:1");
  const max = cropFromView(4032, 3024, "1:1", { cx: 0.5, cy: 0.5, zoom: 99 });
  assert.ok(Math.abs(max.width - base.width / 5) <= 2);
});

test("tamanho final e redução a 1080p antes de enviar", () => {
  assert.deepEqual(outputSize({ left: 0, top: 0, width: 2160, height: 3840 }, "video"), { width: 1080, height: 1920 });
  assert.deepEqual(outputSize({ left: 0, top: 0, width: 800, height: 1000 }, "photo"), { width: 800, height: 1000 }, "não aumenta");
  assert.deepEqual(uploadVideoSize(3840, 2160), { width: 1920, height: 1080 });
  assert.deepEqual(uploadVideoSize(2160, 3840), { width: 1080, height: 1920 });
  assert.equal(uploadVideoSize(1920, 1080), null, "1080p já não se reduz");
});

test("trecho do vídeo: o X fica nos 2 min 20 s; as outras redes usam o vídeo inteiro", () => {
  assert.deepEqual(trimFor("twitter", 170, null), { start: 0, end: 140 });
  assert.equal(trimFor("instagram", 170, null), null);
  assert.deepEqual(trimFor("twitter", 170, { start: 20, end: 170 }), { start: 20, end: 160 });
  assert.deepEqual(trimFor("tiktok", 170, { start: 19, end: 75 }), { start: 19, end: 75 });
  assert.deepEqual(networksOverVideoLimit(170, ["linkedin", "twitter", "tiktok"]), ["twitter"]);
});

test("objetos do armazenamento: nome criado pelo servidor e só a própria conta lhes chega", () => {
  const name = objectNameFor(42, UUID, "video/quicktime");
  assert.equal(name, `social/42/${UUID}.mov`);
  assert.equal(isOwnedObject(42, name), true);
  assert.equal(isOwnedObject(7, name), false, "outra conta");
  assert.equal(isOwnedObject(42, `social/42/../7/${UUID}.mov`), false);
  assert.equal(isOwnedObject(42, `social/42/${UUID}.exe`), false);
  assert.equal(isOwnedObject(42, `gs://outro/social/42/${UUID}.mov`), false);
  assert.equal(isOwnedObject(42, undefined), false);
});

test("bucket: CORS só para o site e apagar ao fim de 30 dias; nome do bucket validado", () => {
  const origins = allowedOrigins({ NODE_ENV: "production" });
  assert.deepEqual(origins, ["https://www.responderja.pt", "https://responderja.pt"]);
  const p = bucketPolicy(origins);
  assert.deepEqual(p.cors[0].origin, origins);
  assert.ok(p.cors[0].method.includes("PUT"));
  assert.deepEqual(p.lifecycle.rule[0], { action: { type: "Delete" }, condition: { age: 30 } });
  assert.equal(mediaBucket({ SOCIAL_MEDIA_BUCKET: "responder-ja-social" }), "responder-ja-social");
  assert.equal(mediaBucket({ SOCIAL_MEDIA_BUCKET: "../x" }), null);
  assert.equal(mediaBucket({}), null);
});

test("endereço de leitura assinado (V4 da Google): assinatura válida, 15 minutos, caminho codificado", () => {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
  const now = new Date("2026-12-07T16:40:00Z");
  const url = new URL(signedReadUrl({ bucket: "responder-ja-social", objectName: `social/42/${UUID}.mp4`, clientEmail: "ia@proj.iam.gserviceaccount.com", privateKey: pem, expiresSeconds: 900, now }));
  assert.equal(url.host, "storage.googleapis.com");
  assert.equal(url.pathname, `/responder-ja-social/social/42/${UUID}.mp4`);
  assert.equal(url.searchParams.get("X-Goog-Expires"), "900");
  assert.equal(url.searchParams.get("X-Goog-Date"), "20261207T164000Z");
  assert.equal(url.searchParams.get("X-Goog-Credential"), "ia@proj.iam.gserviceaccount.com/20261207/auto/storage/goog4_request");
  // Refaz a mensagem assinada como a Google a refaz e confirma a assinatura com a chave pública.
  const sig = url.searchParams.get("X-Goog-Signature")!;
  url.searchParams.delete("X-Goog-Signature");
  const q = [...url.searchParams.entries()].sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join("&");
  const canonical = ["GET", url.pathname, q, "host:storage.googleapis.com\n", "host", "UNSIGNED-PAYLOAD"].join("\n");
  const toSign = ["GOOG4-RSA-SHA256", "20261207T164000Z", "20261207/auto/storage/goog4_request", createHash("sha256").update(canonical).digest("hex")].join("\n");
  assert.ok(createVerify("RSA-SHA256").update(toSign).verify(publicKey, sig, "hex"));
});

test("pedido: com fotos ou vídeo a ideia é opcional; redes escolhidas; ficheiros com nome válido", () => {
  const media = [{ objectName: `social/42/${UUID}.mp4`, type: "video/mp4", name: "jantar.mp4" }];
  const r = validateGenerateInput({ idea: "", media, platforms: ["instagram"] });
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.deepEqual(r.value.platforms, ["instagram"]);
    assert.equal(r.value.media[0].type, "video/mp4");
  }
  assert.equal(validateGenerateInput({ idea: "", media: [] }).ok, false, "sem ideia nem ficheiros");
  assert.equal(validateGenerateInput({ idea: "abc", platforms: [] }).ok, false);
  assert.equal(validateGenerateInput({ idea: "abc", platforms: ["myspace"] }).ok, false);
  assert.equal(validateGenerateInput({ idea: "abc", media: [{ objectName: "x", type: "text/html" }] }).ok, false);
  assert.equal(validateGenerateInput({ idea: "abc", media: [media[0], media[0]] }).ok, false, "dois vídeos");
});

test("prompt com multimédia: só as redes pedidas, descrição do que viu, sem inventar factos", () => {
  const p = buildDraftsPrompt({ idea: "", tone: "warm", language: "pt-PT", platforms: ["instagram", "tiktok"], media: [{ type: "video/mp4" }] });
  assert.match(p, /based only on the attached media/);
  assert.match(p, /1 video/);
  assert.match(p, /mediaDescription/);
  assert.match(p, /Never invent facts/);
  assert.match(p, /1\. instagram/);
  assert.match(p, /2\. tiktok/);
  assert.ok(!/linkedin:/.test(p) && !/twitter \(X\)/.test(p), "só as redes pedidas");
  const plain = buildDraftsPrompt({ idea: "Menu de Natal", tone: "warm", language: "pt-PT" });
  assert.ok(!/mediaDescription/.test(plain));
  assert.match(plain, /5\. tiktok/);
});

test("resposta: esquema e leitura só das redes pedidas, com o que a IA viu", () => {
  const schema = draftsResponseSchema(["instagram"], true);
  assert.deepEqual(schema.required, ["instagram", "mediaDescription"]);
  const json = JSON.stringify({ instagram: { content: "Olá 🎄", imagePrompt: "x" }, mediaDescription: "Esplanada com luzes." });
  const parsed = parseDraftsResponse(json, ["instagram"]);
  assert.equal(parsed.ok, true);
  if (parsed.ok) assert.deepEqual(parsed.value.map((d) => d.platform), ["instagram"]);
  assert.equal(parseMediaDescription(json), "Esplanada com luzes.");
  assert.equal(parseMediaDescription("lixo"), "");
});

test("rota: confirma dono e envio antes de gastar uma geração; a IA lê do armazenamento (gs://)", () => {
  const src = readFileSync(new URL("../server/routes/social.ts", import.meta.url), "utf8");
  const gen = src.slice(src.indexOf('router.post("/generate"'));
  assert.ok(gen.indexOf("checkUploadedMedia") < gen.indexOf("guard(req, res)"), "ficheiros verificados antes de contar a geração");
  assert.match(src, /isOwnedObject\(userId, m\.objectName\)/);
  assert.match(src, /fileData: \{ fileUri: gsUri/);
  assert.match(src, /allowedOrigins\(\)\.includes\(origin\)/);
  assert.ok(!/@vercel\/blob/.test(src), "sem Vercel Blob (bloqueia no plano Hobby)");
});

test("tempo para a IA ler um vídeo cabe na função da Vercel", () => {
  const cfg = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  assert.ok(MEDIA_AI_BUDGET_MS + 5_000 <= cfg.functions["api/index.ts"].maxDuration * 1000);
});

test("mensagens dos ficheiros também em inglês e espanhol (servidor e browser usam as mesmas)", async () => {
  const { translateMessage } = await import("../server/i18n/messages.ts");
  assert.equal(translateMessage("O vídeo tem 3 min 20 s, mais do que os 3 min permitidos. Corte-o antes de o enviar.", "en"), "The video is 3 min 20 s long, more than the 3 min allowed. Trim it before uploading.");
  assert.equal(translateMessage("«apresentacao.avi» não pode ser usado. Envie fotos JPG, PNG, HEIC ou WebP, ou vídeos MP4 ou MOV.", "es"), "«apresentacao.avi» no se puede usar. Envíe fotos JPG, PNG, HEIC o WebP, o vídeos MP4 o MOV.");
  assert.equal(translateMessage("Use até 10 fotos ou 1 vídeo por post, não os dois.", "en"), "Use up to 10 photos or 1 video per post, not both.");
  assert.equal(translateMessage("O vídeo tem 1,2 GB, mais do que os 500 MB permitidos. No telemóvel, grave em 1080p em vez de 4K, ou corte o vídeo antes de o enviar.", "en"), "The video is 1,2 GB, more than the 500 MB allowed. On your phone, record in 1080p instead of 4K, or trim the video before uploading.");
});

test("acesso da conta de serviço: JWT RS256 com o âmbito do armazenamento, válido 1 hora", async () => {
  const { serviceAccountAssertion } = await import("../server/services/social-media-store.ts");
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const jwt = serviceAccountAssertion({ clientEmail: "ia@proj.iam.gserviceaccount.com", privateKey: privateKey.export({ type: "pkcs8", format: "pem" }).toString(), scope: "https://www.googleapis.com/auth/devstorage.read_write", now: 1_800_000_000_000 });
  const [h, p, sig] = jwt.split(".");
  assert.deepEqual(JSON.parse(Buffer.from(h, "base64url").toString()), { alg: "RS256", typ: "JWT" });
  const claims = JSON.parse(Buffer.from(p, "base64url").toString());
  assert.equal(claims.aud, "https://oauth2.googleapis.com/token");
  assert.equal(claims.scope, "https://www.googleapis.com/auth/devstorage.read_write");
  assert.equal(claims.exp - claims.iat, 3600);
  assert.ok(createVerify("RSA-SHA256").update(`${h}.${p}`).verify(publicKey, Buffer.from(sig, "base64url")));
});

test("corte encostado à borda começa em 0 e nunca passa da imagem (antes começava em 2 e saía 2 px)", () => {
  const v = centeredCrop(1920, 1080, "9:16");
  assert.equal(v.top, 0);
  assert.ok(v.top + v.height <= 1080);
  const p = cropFromView(1600, 1200, "4:5", { cx: 0, cy: 0.5, zoom: 1.5 });
  assert.equal(p.left, 0);
  for (const [w, h, r] of [[1920, 1080, "16:9"], [1080, 1920, "9:16"], [1001, 999, "1:1"], [4032, 3024, "4:5"]] as const) {
    const c = centeredCrop(w, h, r);
    assert.ok(c.left >= 0 && c.top >= 0 && c.left + c.width <= w && c.top + c.height <= h, `${w}x${h} ${r}: ${JSON.stringify(c)}`);
  }
});
