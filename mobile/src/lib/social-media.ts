// Fotografias e vídeos enviados pela pessoa (maqueta 3A, aprovada a 23/12/2026). As regras são as de shared/social-media.ts, que a
// app não importa; tests/app-social.test.ts compara as duas. Sem dependências nativas, para os testes em Node.
import { t } from './i18n-core';
import type { Rede } from './social';

export const LIMITES = { fotoBytes: 20 * 1024 * 1024, videoBytes: 500 * 1024 * 1024, videoSegundos: 180, fotos: 10, dias: 30 } as const;
const POR_EXTENSAO: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', heif: 'image/heif', mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime',
};
const TIPOS = new Set(Object.values(POR_EXTENSAO));
export type Especie = 'foto' | 'video';

export function tipoDe(nome: string, tipo?: string | null): string | null {
  const dito = String(tipo || '').toLowerCase();
  return TIPOS.has(dito) ? dito : POR_EXTENSAO[String(nome).toLowerCase().split('.').pop() || ''] ?? null;
}
export const especieDe = (tipo: string): Especie => (tipo.startsWith('video/') ? 'video' : 'foto');

/** Até 10 fotografias ou 1 vídeo, não os dois. Devolve o que está errado, ou nulo. */
export function erroDoConjunto(tipos: (string | null)[]): string | null {
  if (tipos.some((x) => !x)) return t('Há um ficheiro que não pode ser usado. Envie fotografias JPG, PNG, HEIC ou WebP, ou vídeos MP4 ou MOV.', 'One of the files cannot be used. Send JPG, PNG, HEIC or WebP photos, or MP4 or MOV videos.', 'Hay un archivo que no se puede usar. Envíe fotos JPG, PNG, HEIC o WebP, o vídeos MP4 o MOV.');
  const videos = tipos.filter((x) => especieDe(x!) === 'video').length;
  if (videos > 1 || (videos && tipos.length > videos) || tipos.length > LIMITES.fotos) {
    return t(`Use até ${LIMITES.fotos} fotografias ou 1 vídeo, não os dois.`, `Use up to ${LIMITES.fotos} photos or 1 video, not both.`, `Use hasta ${LIMITES.fotos} fotos o 1 vídeo, no ambos.`);
  }
  return null;
}

export function erroDoFicheiro(f: { especie: Especie; bytes: number; segundos?: number }): string | null {
  if (!(f.bytes > 0)) return t('O ficheiro está vazio.', 'The file is empty.', 'El archivo está vacío.');
  if (f.especie === 'foto') return f.bytes > LIMITES.fotoBytes ? t('A fotografia tem mais de 20 MB.', 'The photo is larger than 20 MB.', 'La foto pesa más de 20 MB.') : null;
  if (f.segundos !== undefined && f.segundos > LIMITES.videoSegundos + 0.5) return t('O vídeo tem mais de 3 minutos. Corte-o antes de o enviar.', 'The video is longer than 3 minutes. Trim it before sending.', 'El vídeo dura más de 3 minutos. Recórtelo antes de enviarlo.');
  return f.bytes > LIMITES.videoBytes ? t('O vídeo tem mais de 500 MB. Grave em 1080p em vez de 4K, ou corte-o.', 'The video is larger than 500 MB. Record in 1080p instead of 4K, or trim it.', 'El vídeo pesa más de 500 MB. Grabe en 1080p en vez de 4K, o recórtelo.') : null;
}

/** Proporção da fotografia em cada rede (igual a NETWORK_MEDIA do site). */
export const FOTO_NA_REDE: Record<Rede, string> = { linkedin: '1:1', twitter: '16:9', instagram: '4:5', facebook: '4:5', tiktok: '9:16', google_business: '4:3' };
export const proporcao = (r: string): number => { const [w, h] = r.split(':').map(Number); return w > 0 && h > 0 ? w / h : 1; };

const par = (n: number) => Math.max(2, Math.floor(n / 2) * 2);
const parPos = (n: number) => Math.max(0, Math.floor(n / 2) * 2);
/** O maior corte com a proporção pedida, ao centro: o mesmo que o site faz. */
export function corteAoCentro(w: number, h: number, r: string): { originX: number; originY: number; width: number; height: number } {
  let width = w, height = Math.round(w / proporcao(r));
  if (height > h) { height = h; width = Math.round(h * proporcao(r)); }
  width = par(Math.min(width, w)); height = par(Math.min(height, h));
  return { originX: parPos(Math.floor((w - width) / 2)), originY: parPos(Math.floor((h - height) / 2)), width, height };
}

export const minutos = (s: number) => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;
