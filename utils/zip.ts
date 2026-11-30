// ZIP no browser (fflate, sem dependências). Usado nas exportações do módulo Social.
import { zipSync, strToU8 } from 'fflate';

export type ZipEntry = { name: string; text?: string; bytes?: Uint8Array };

export function makeZip(entries: ZipEntry[]): Blob {
  const files: Record<string, Uint8Array> = {};
  for (const e of entries) {
    let name = e.name;
    for (let i = 2; files[name]; i++) name = e.name.replace(/(\.[^.]+)?$/, `-${i}$1`);
    files[name] = e.bytes ?? strToU8(e.text ?? '');
  }
  return new Blob([zipSync(files, { level: 6 })], { type: 'application/zip' });
}

export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Bytes de uma imagem (o endereço assinado da biblioteca é do próprio site). */
export async function fetchBytes(url: string): Promise<{ bytes: Uint8Array; mime: string }> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Imagem indisponível (${res.status})`);
  return { bytes: new Uint8Array(await res.arrayBuffer()), mime: res.headers.get('content-type') || 'image/png' };
}
