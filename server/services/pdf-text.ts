// RJ-13.1: texto de um PDF anexado a uma reclamação (ex.: ficha do Livro de Reclamações Eletrónico).
// Lido no servidor, sem IA: o PDF não sai do Responder Já e não é guardado; só o texto fica na reclamação.
import { extractText, getDocumentProxy } from "unpdf";
import { withTimeout } from "../utils/timeout.js";

export const MAX_PDF_BYTES = 5 * 1024 * 1024;
export const MAX_PDF_PAGES = 20;
export const MAX_PDF_ATTACHMENTS = 3;
/** Texto lido por PDF (uma ficha do livro tem menos de 5 000 caracteres). */
const MAX_PDF_CHARS = 200_000;

/** É um PDF? Pelo tipo declarado ou pelo nome, e confirmado pelos primeiros bytes («%PDF-»). */
export function looksLikePdf(contentType: string, filename: string, bytes?: Uint8Array): boolean {
  const declared = /application\/pdf/i.test(contentType) || /\.pdf$/i.test(filename);
  if (!bytes) return declared;
  return declared && bytes.length > 4 && String.fromCharCode(...bytes.slice(0, 5)) === "%PDF-";
}

/** Texto do PDF, uma linha por bloco. Devolve null se não for possível ler (PDF digitalizado, protegido ou grande). */
export async function pdfToText(bytes: Uint8Array): Promise<string | null> {
  if (!bytes.length || bytes.length > MAX_PDF_BYTES) return null;
  let pdf: Awaited<ReturnType<typeof getDocumentProxy>> | null = null;
  try {
    pdf = await withTimeout(getDocumentProxy(new Uint8Array(bytes)), 8_000, "abrir PDF");
    if (pdf.numPages > MAX_PDF_PAGES) return null;
    const { text } = await withTimeout(extractText(pdf, { mergePages: true }), 8_000, "ler PDF");
    const clean = String(text || "").slice(0, MAX_PDF_CHARS).replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
    return clean || null;
  } catch (error: any) {
    console.error("[complaints] PDF ilegível:", error?.message);
    return null;
  } finally {
    // Sem isto, cada PDF fica na memória da função enquanto ela estiver ativa (revisão do PR #149).
    await pdf?.loadingTask.destroy().catch(() => {});
  }
}
