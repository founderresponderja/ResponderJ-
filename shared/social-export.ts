// Módulo Social: exportação (maqueta aprovada a 30/11/2026). Funções puras, sem browser,
// testadas em tests/social-export.test.ts.

export interface ExportDraft { platform: string; label: string; content: string }
export interface ExportHistoryItem { id: number; idea: string; tone: string; language: string; createdAt: string; drafts: ExportDraft[] }

/** Um campo CSV: entre aspas se tiver separador, aspas ou mudança de linha; neutraliza fórmulas do Excel. */
export function csvField(v: unknown): string {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV do histórico: uma linha por post (ideia × rede). Separador «;» e BOM para o Excel em português. */
export function historyCsv(items: ExportHistoryItem[]): string {
  // «Gerado por IA»: marca legível por máquina (Regulamento da IA, art. 50.º, n.º 2).
  const header = ["Data", "Ideia", "Tom", "Língua", "Rede", "Texto", "Gerado por IA"];
  const lines = [header.join(";")];
  for (const h of items) {
    for (const d of h.drafts || []) {
      lines.push([h.createdAt?.slice(0, 10), h.idea, h.tone, h.language, d.label, d.content, "sim"].map(csvField).join(";"));
    }
  }
  return "﻿" + lines.join("\r\n") + "\r\n";
}

const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
export const extensionFor = (mime?: string | null) => EXT[String(mime || "").toLowerCase()] || "png";

/** Nome de ficheiro seguro: sem acentos nem caracteres especiais. */
export function safeName(s: string, max = 40): string {
  const base = String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase().slice(0, max);
  return base || "post";
}

/** Ficheiros de texto do ZIP «Exportar os 5 posts»: um .txt por rede, com o texto editado. */
export function postTextFiles(idea: string, drafts: ExportDraft[], texts: Record<string, string>): Array<{ name: string; text: string }> {
  const prefix = safeName(idea, 30);
  return drafts.map((d) => ({ name: `${prefix}-${safeName(d.label, 12)}.txt`, text: texts[d.platform] ?? d.content }));
}
