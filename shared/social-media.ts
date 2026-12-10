// Redes sociais · fotos e vídeos (Social PR 1). Regras partilhadas pelo browser e pelo servidor,
// sem dependências, para poderem ser testadas (tests/social-media.test.ts).
//
// Decisões (Luís, 07/12/2026): ficheiros no Google Cloud Storage (Frankfurt), apagados ao fim de
// 30 dias; fotos até 20 MB; vídeos até 3 minutos (reduzidos a 1080p no browser antes do envio),
// com 500 MB como teto técnico; até 10 fotos ou 1 vídeo por post; cortes feitos no browser.

export const MEDIA_LIMITS = {
  photoMaxBytes: 20 * 1024 * 1024,
  videoMaxBytes: 500 * 1024 * 1024,
  videoMaxSeconds: 180,
  maxPhotos: 10,
  maxVideos: 1,
  retentionDays: 30,
  /** Vídeos maiores do que isto (lado menor) são reduzidos no browser antes de enviar. */
  videoUploadShortSide: 1080,
} as const;

export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"] as const;
export const VIDEO_TYPES = ["video/mp4", "video/quicktime"] as const;

const EXT_TO_TYPE: Record<string, string> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", heic: "image/heic", heif: "image/heif",
  mp4: "video/mp4", m4v: "video/mp4", mov: "video/quicktime",
};
const TYPE_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "image/heif": "heif",
  "video/mp4": "mp4", "video/quicktime": "mov",
};

export type MediaKind = "photo" | "video";
export interface MediaFileInfo { name: string; type: string; size: number; durationSec?: number }

type Result<T> = { ok: true; value: T } | { ok: false; error: string };

const MB = 1024 * 1024;
const fmtMb = (bytes: number) => `${Math.round(bytes / MB)} MB`;
const fmtSize = (bytes: number) => (bytes >= 1024 * MB ? `${(bytes / (1024 * MB)).toFixed(1).replace(".", ",")} GB` : fmtMb(bytes));

/** Tipo real do ficheiro: alguns browsers (Windows, HEIC) entregam type vazio; usa-se a extensão. */
export function normalizeMediaType(name: string, type: string): string {
  const t = String(type || "").toLowerCase().trim();
  if (t && (PHOTO_TYPES as readonly string[]).concat(VIDEO_TYPES).includes(t)) return t;
  const ext = String(name || "").toLowerCase().split(".").pop() || "";
  return EXT_TO_TYPE[ext] || t;
}

export function mediaKind(type: string): MediaKind | null {
  if ((PHOTO_TYPES as readonly string[]).includes(type)) return "photo";
  if ((VIDEO_TYPES as readonly string[]).includes(type)) return "video";
  return null;
}

export const extensionForType = (type: string) => TYPE_TO_EXT[type] || "bin";

/**
 * «accept» do campo de ficheiro. Num ecrã tátil fica sem filtro: com só tipos de imagem e vídeo, o
 * Chrome no Android abre o seletor de fotos do sistema e não deixa escolher um ficheiro (Luís,
 * 10/12/2026). O tipo é validado depois em validateMediaFile, por isso nada passa sem ser visto.
 */
export function mediaInputAccept(coarsePointer: boolean): string | undefined {
  return coarsePointer ? undefined : [...PHOTO_TYPES, ".heic", ".heif", ...VIDEO_TYPES, ".mov"].join(",");
}

/** Valida um ficheiro isolado. A duração é medida no browser; o servidor volta a ver tamanho e tipo. */
export function validateMediaFile(file: MediaFileInfo): Result<{ kind: MediaKind; type: string }> {
  const type = normalizeMediaType(file.name, file.type);
  const kind = mediaKind(type);
  if (!kind) return { ok: false, error: `«${file.name}» não pode ser usado. Envie fotos JPG, PNG, HEIC ou WebP, ou vídeos MP4 ou MOV.` };
  const size = Number(file.size);
  if (!Number.isFinite(size) || size <= 0) return { ok: false, error: `«${file.name}» está vazio.` };
  if (kind === "photo" && size > MEDIA_LIMITS.photoMaxBytes) {
    return { ok: false, error: `A foto «${file.name}» tem ${fmtSize(size)}, mais do que os ${fmtMb(MEDIA_LIMITS.photoMaxBytes)} permitidos.` };
  }
  if (kind === "video" && size > MEDIA_LIMITS.videoMaxBytes) {
    return { ok: false, error: `O vídeo tem ${fmtSize(size)}, mais do que os ${fmtMb(MEDIA_LIMITS.videoMaxBytes)} permitidos. No telemóvel, grave em 1080p em vez de 4K, ou corte o vídeo antes de o enviar.` };
  }
  if (kind === "video" && file.durationSec !== undefined && file.durationSec > MEDIA_LIMITS.videoMaxSeconds + 0.5) {
    return { ok: false, error: `O vídeo tem ${formatDuration(file.durationSec)}, mais do que os ${formatDuration(MEDIA_LIMITS.videoMaxSeconds)} permitidos. Corte-o antes de o enviar.` };
  }
  return { ok: true, value: { kind, type } };
}

/** Valida o conjunto de um post: até 10 fotos ou 1 vídeo (não se misturam vários vídeos). */
export function validateMediaSet(files: { type: string; name?: string }[]): Result<{ photos: number; videos: number }> {
  let photos = 0;
  let videos = 0;
  for (const f of files) {
    const kind = mediaKind(normalizeMediaType(f.name || "", f.type));
    if (kind === "photo") photos += 1;
    else if (kind === "video") videos += 1;
    // Com o nome, a mesma frase de validateMediaFile (diz o ficheiro e os formatos aceites).
    else return { ok: false, error: f.name ? `«${f.name}» não pode ser usado. Envie fotos JPG, PNG, HEIC ou WebP, ou vídeos MP4 ou MOV.` : "Há um ficheiro que não é foto nem vídeo." };
  }
  if (videos > MEDIA_LIMITS.maxVideos) return { ok: false, error: "Só pode usar 1 vídeo por post." };
  if (videos > 0 && photos > 0) return { ok: false, error: "Use até 10 fotos ou 1 vídeo por post, não os dois." };
  if (photos > MEDIA_LIMITS.maxPhotos) return { ok: false, error: `Só pode usar até ${MEDIA_LIMITS.maxPhotos} fotos por post.` };
  return { ok: true, value: { photos, videos } };
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (m === 0) return `${r} s`;
  return r === 0 ? `${m} min` : `${m} min ${r} s`;
}

// ---- Formato de cada rede -------------------------------------------------------------------

export type MediaPlatform = "linkedin" | "twitter" | "instagram" | "facebook" | "tiktok";

/**
 * Proporção da foto e do vídeo em cada rede (maqueta aprovada a 07/12/2026). maxVideoSeconds só
 * onde o limite fica abaixo dos 3 minutos aceites aqui: X, contas sem assinatura, 2 min 20 s.
 */
export const NETWORK_MEDIA: Record<MediaPlatform, { label: string; photo: string; video: string; maxVideoSeconds?: number }> = {
  linkedin: { label: "LinkedIn", photo: "1:1", video: "1:1" },
  twitter: { label: "X", photo: "16:9", video: "16:9", maxVideoSeconds: 140 },
  instagram: { label: "Instagram", photo: "4:5", video: "9:16" },
  facebook: { label: "Facebook", photo: "4:5", video: "4:5" },
  tiktok: { label: "TikTok", photo: "9:16", video: "9:16" },
};

export function parseRatio(ratio: string): number {
  const [w, h] = String(ratio).split(":").map(Number);
  if (!(w > 0) || !(h > 0)) throw new Error(`Proporção inválida: ${ratio}`);
  return w / h;
}

export interface CropRect { left: number; top: number; width: number; height: number }

/** Maior retângulo com a proporção pedida, centrado (o corte automático). Valores inteiros e pares (vídeo). */
export function centeredCrop(srcW: number, srcH: number, ratio: string): CropRect {
  const r = parseRatio(ratio);
  let width = srcW;
  let height = Math.round(srcW / r);
  if (height > srcH) {
    height = srcH;
    width = Math.round(srcH * r);
  }
  width = even(Math.min(width, srcW));
  height = even(Math.min(height, srcH));
  return { left: evenPos(Math.floor((srcW - width) / 2)), top: evenPos(Math.floor((srcH - height) / 2)), width, height };
}

/** Medidas pares (os codificadores de vídeo exigem), no mínimo 2. */
const even = (n: number) => Math.max(2, Math.floor(n / 2) * 2);
/** Posições pares, a partir de 0. */
const evenPos = (n: number) => Math.max(0, Math.floor(n / 2) * 2);

/**
 * Corte ajustado pelo utilizador: centro (0–1) e aproximação (1 = maior corte possível).
 * Mantém sempre a proporção e nunca sai da imagem.
 */
export function cropFromView(srcW: number, srcH: number, ratio: string, view: { cx: number; cy: number; zoom: number }): CropRect {
  const base = centeredCrop(srcW, srcH, ratio);
  const zoom = Math.min(Math.max(view.zoom || 1, 1), 5);
  const width = even(base.width / zoom);
  const height = even(base.height / zoom);
  const cx = clamp01(view.cx) * srcW;
  const cy = clamp01(view.cy) * srcH;
  const left = evenPos(Math.min(Math.max(cx - width / 2, 0), srcW - width));
  const top = evenPos(Math.min(Math.max(cy - height / 2, 0), srcH - height));
  return { left: Math.min(left, srcW - width), top: Math.min(top, srcH - height), width, height };
}

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(Math.max(n, 0), 1) : 0.5);

/** Tamanho final para publicar: o lado maior até 1920 px (vídeo) ou 2160 px (foto), sem aumentar. */
export function outputSize(crop: CropRect, kind: MediaKind): { width: number; height: number } {
  const maxLong = kind === "video" ? 1920 : 2160;
  const long = Math.max(crop.width, crop.height);
  const scale = long > maxLong ? maxLong / long : 1;
  return { width: even(crop.width * scale), height: even(crop.height * scale) };
}

/** Tamanho a enviar: vídeos acima de 1080p são reduzidos (lado menor = 1080), mantendo a proporção. */
export function uploadVideoSize(width: number, height: number): { width: number; height: number } | null {
  const short = Math.min(width, height);
  if (short <= MEDIA_LIMITS.videoUploadShortSide) return null;
  const scale = MEDIA_LIMITS.videoUploadShortSide / short;
  return { width: even(width * scale), height: even(height * scale) };
}

/** Trecho a usar numa rede: o escolhido, ou os primeiros segundos permitidos pela rede. */
export function trimFor(platform: MediaPlatform, durationSec: number, chosen?: { start: number; end: number } | null): { start: number; end: number } | null {
  const max = NETWORK_MEDIA[platform].maxVideoSeconds;
  if (chosen && chosen.end > chosen.start) {
    const start = Math.max(0, chosen.start);
    const end = Math.min(durationSec, chosen.end, max ? start + max : Infinity);
    return { start, end };
  }
  if (max && durationSec > max) return { start: 0, end: max };
  return null;
}

export const networksOverVideoLimit = (durationSec: number, platforms: MediaPlatform[]) =>
  platforms.filter((p) => {
    const max = NETWORK_MEDIA[p].maxVideoSeconds;
    return !!max && durationSec > max;
  });

// ---- Objetos no armazenamento ---------------------------------------------------------------

const OBJECT_RE = /^social\/(\d+)\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|heic|heif|mp4|mov)$/;

export function objectNameFor(userId: number, uuid: string, type: string): string {
  return `social/${userId}/${uuid.toLowerCase()}.${extensionForType(type)}`;
}

/** O objeto pertence a esta conta e tem um nome criado por nós (nada de caminhos inventados). */
export function isOwnedObject(userId: number, objectName: unknown): boolean {
  const m = OBJECT_RE.exec(String(objectName || ""));
  return !!m && Number(m[1]) === userId;
}

export function typeFromObjectName(objectName: string): string {
  const ext = objectName.split(".").pop() || "";
  return EXT_TO_TYPE[ext] || "";
}
