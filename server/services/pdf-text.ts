// RJ-13.1: texto de um PDF anexado a uma reclamação (ex.: ficha do Livro de Reclamações Eletrónico).
// Lido no servidor, sem IA: o PDF não sai do Responder Já e não é guardado; só o texto fica na reclamação.
import { Worker } from "node:worker_threads";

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

/** Quanto tempo e memória um PDF pode gastar (a ficha do livro lê-se em meio segundo e ocupa menos de 5 MB). */
const PDF_LIMITS = { ms: 6_000, heapMb: 192, bytes: 64 * 1024 * 1024 };

/** Lê o PDF à parte (pdf-worker.mjs, que a Vercel leva por estar escrito aqui). Rejeita se passar do tempo ou da memória. */
function readApart(bytes: Uint8Array): Promise<string> {
  const worker = new Worker(new URL("./pdf-worker.mjs", import.meta.url), {
    workerData: { bytes: new Uint8Array(bytes), maxPages: MAX_PDF_PAGES, maxChars: MAX_PDF_CHARS, maxMemory: PDF_LIMITS.bytes },
    resourceLimits: { maxOldGenerationSizeMb: PDF_LIMITS.heapMb, maxYoungGenerationSizeMb: 32 },
    env: {},
    execArgv: [],
  });
  let timer: NodeJS.Timeout;
  return new Promise<string>((resolve, reject) => {
    timer = setTimeout(() => reject(new Error("demorou demasiado")), PDF_LIMITS.ms);
    worker.once("message", resolve);
    worker.once("error", reject);
    worker.once("exit", () => reject(new Error("terminou sem texto")));
  }).finally(() => { clearTimeout(timer); return worker.terminate(); });
}

/** Um PDF de cada vez em cada servidor: vários emails ao mesmo tempo não somam memória. */
let queue: Promise<unknown> = Promise.resolve();

/** Texto do PDF, uma linha por bloco. Devolve null se não for possível ler (PDF digitalizado, protegido ou grande). */
export async function pdfToText(bytes: Uint8Array): Promise<string | null> {
  if (!bytes.length || bytes.length > MAX_PDF_BYTES) return null;
  try {
    const turn = queue.then(() => readApart(bytes));
    queue = turn.catch(() => {});
    const text = await turn;
    return text.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim() || null;
  } catch (error: any) {
    console.error("[complaints] PDF ilegível:", error?.message);
    return null;
  }
}
