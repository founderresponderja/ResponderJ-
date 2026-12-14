// RJ-13.1: texto dos PDF anexados às reclamações (sem base de dados, para testar).
import { maskIdentityDocument } from "./complaint-logic.js";
import { MAX_PDF_ATTACHMENTS, MAX_PDF_BYTES, looksLikePdf, pdfToText } from "./pdf-text.js";

export type InboundAttachment = { filename?: string; content_type?: string; size?: number; download_url?: string };

/**
 * Texto dos PDF anexados (até 3, 5 MB cada). A ficha do Livro de Reclamações pode vir só em PDF.
 * Um anexo que falhe não impede guardar a reclamação: fica anotado no texto.
 */
export async function attachmentsText(
  fetchList: () => Promise<InboundAttachment[]>,
  download: (url: string) => Promise<Uint8Array | null>,
): Promise<string> {
  let list: InboundAttachment[];
  try {
    list = await fetchList();
  } catch (error: any) {
    // A reclamação é guardada na mesma (não se perde), mas fica escrito que os anexos não foram lidos.
    console.error("[complaints] lista de anexos falhou:", error?.message);
    return "--- Anexos: não foi possível ler (abra o email original para ver se há uma ficha em PDF) ---";
  }
  const parts: string[] = [];
  let read = 0;
  for (const a of Array.isArray(list) ? list : []) {
    const name = String(a?.filename || "anexo.pdf").slice(0, 120);
    if (!looksLikePdf(String(a?.content_type || ""), name)) continue;
    if (read >= MAX_PDF_ATTACHMENTS || Number(a?.size || 0) > MAX_PDF_BYTES || !a?.download_url) {
      parts.push(`--- Anexo ${name}: não lido (máximo ${MAX_PDF_ATTACHMENTS} PDF de 5 MB) ---`);
      continue;
    }
    read++;
    const bytes = await download(a.download_url).catch(() => null);
    const text = bytes && looksLikePdf(String(a?.content_type || ""), name, bytes) ? await pdfToText(bytes) : null;
    parts.push(text ? `--- Anexo ${name} ---\n${maskIdentityDocument(text)}` : `--- Anexo ${name}: não foi possível ler o texto (abra o original no email) ---`);
  }
  return parts.join("\n\n");
}
