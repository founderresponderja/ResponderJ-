// Redes sociais · fotos e vídeos no browser (Social PR 1): medir, reduzir, enviar, cortar.
// Os cortes acontecem no computador/telemóvel de quem usa (biblioteca Mediabunny, gratuita, com a
// placa gráfica via WebCodecs). Nada disto gasta gerações. Regras em shared/social-media.ts.
import type { CropRect, MediaKind } from '../shared/social-media';
import { uploadVideoSize } from '../shared/social-media';

export interface ProbedMedia { kind: MediaKind; width: number; height: number; durationSec?: number }

/** Mede a foto ou o vídeo. Devolve null quando o browser não o consegue abrir (ex.: HEIC no Chrome). */
export async function probeMedia(source: Blob | string, kind: MediaKind): Promise<ProbedMedia | null> {
  const url = typeof source === 'string' ? source : URL.createObjectURL(source);
  try {
    if (kind === 'photo') {
      const img = await loadImage(url);
      return { kind, width: img.naturalWidth, height: img.naturalHeight };
    }
    const video = await loadVideo(url);
    return { kind, width: video.videoWidth, height: video.videoHeight, durationSec: video.duration };
  } catch {
    return null;
  } finally {
    if (typeof source !== 'string') URL.revokeObjectURL(url);
  }
}

export function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image'));
    img.src = url;
  });
}

function loadVideo(url: string): Promise<HTMLVideoElement> {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.muted = true;
    v.crossOrigin = 'anonymous';
    v.onloadedmetadata = () => resolve(v);
    v.onerror = () => reject(new Error('video'));
    v.src = url;
  });
}

/** O browser sabe codificar vídeo (WebCodecs)? Sem isto, não há reduções nem cortes de vídeo. */
export const canProcessVideo = () => typeof window !== 'undefined' && 'VideoEncoder' in window && 'VideoDecoder' in window;

type Progress = (fraction: number) => void;

/** Converte um vídeo: corte, trecho e tamanho. Devolve um MP4. */
export async function convertVideo(
  source: Blob,
  opts: { crop?: CropRect; trim?: { start: number; end: number } | null; width?: number; height?: number },
  onProgress?: Progress,
): Promise<Blob> {
  const mb = await import('mediabunny');
  const input = new mb.Input({ source: new mb.BlobSource(source), formats: mb.ALL_FORMATS });
  const target = new mb.BufferTarget();
  const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: 'in-memory' }), target });
  const conversion = await mb.Conversion.init({
    input,
    output,
    video: { crop: opts.crop, width: opts.width, height: opts.height, fit: opts.width && opts.height ? 'cover' : undefined },
    trim: opts.trim ? { start: opts.trim.start, end: opts.trim.end } : undefined,
  });
  if (!conversion.isValid) throw new Error('Este browser não consegue converter este vídeo.');
  if (onProgress) conversion.onProgress = (p: number) => onProgress(p);
  await conversion.execute();
  return new Blob([target.buffer as ArrayBuffer], { type: 'video/mp4' });
}

/** Vídeos acima de 1080p são reduzidos antes do envio (decisão de 07/12/2026). Sem WebCodecs, vai o original. */
export async function prepareVideoForUpload(file: File, probed: ProbedMedia, onProgress?: Progress): Promise<File> {
  const size = uploadVideoSize(probed.width, probed.height);
  if (!size || !canProcessVideo()) return file;
  try {
    const blob = await convertVideo(file, { width: size.width, height: size.height }, onProgress);
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.mp4', { type: 'video/mp4' });
  } catch {
    return file;
  }
}

/** Corta uma foto para JPEG (qualidade 0,9). */
export async function cropPhoto(source: string, crop: CropRect, out: { width: number; height: number }): Promise<Blob> {
  const img = await loadImage(source);
  const canvas = document.createElement('canvas');
  canvas.width = out.width;
  canvas.height = out.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, crop.left, crop.top, crop.width, crop.height, 0, 0, out.width, out.height);
  return await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('jpeg'))), 'image/jpeg', 0.9));
}

/**
 * Envia o ficheiro diretamente para o Google Cloud Storage, pela sessão criada pelo servidor.
 * Usa XMLHttpRequest para mostrar o progresso do envio.
 */
export function putToSession(uploadUrl: string, file: Blob, contentType: string, onProgress?: Progress, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl);
    xhr.setRequestHeader('Content-Type', contentType);
    xhr.upload.onprogress = (e) => { if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total); };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`upload ${xhr.status}`)));
    xhr.onerror = () => reject(new Error('upload network'));
    xhr.onabort = () => reject(new DOMException('aborted', 'AbortError'));
    signal?.addEventListener('abort', () => xhr.abort());
    xhr.send(file);
  });
}

/** Guarda no telemóvel (partilhar → «Guardar imagem/vídeo») ou descarrega no computador. */
export async function saveOrDownload(blob: Blob, fileName: string): Promise<void> {
  const file = new File([blob], fileName, { type: blob.type });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  const mobile = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
  if (mobile && nav.canShare?.({ files: [file] }) && nav.share) {
    try {
      await nav.share({ files: [file] });
      return;
    } catch (e: any) {
      if (e?.name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
