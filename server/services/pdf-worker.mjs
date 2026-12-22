// Lê o texto de um PDF que veio de fora, à parte do servidor (ver pdf-text.ts): com pouca memória, sem as variáveis
// de ambiente e com alguém a contar o tempo. Se um ficheiro armadilhado o rebentar, o servidor continua.
import { parentPort, workerData } from "node:worker_threads";

const { bytes, maxPages, maxChars, maxMemory } = workerData;

// Um PDF vem comprimido e o tamanho do ficheiro não diz quanto ocupa aberto. O limite do Node só conta os objetos;
// as listas de bytes, que é onde o PDF se abre, contam-se aqui.
let used = 0;
globalThis.Uint8Array = new Proxy(Uint8Array, {
  construct(target, args, newTarget) {
    if (typeof args[0] === "number" && (used += args[0]) > maxMemory) throw new RangeError("PDF demasiado grande depois de aberto");
    return Reflect.construct(target, args, newTarget);
  },
});

// O descompressor do Node trabalha fora destas contas (um PDF de 1 MB chegava a 650 MB). Sem ele, o leitor usa o seu.
globalThis.DecompressionStream = undefined;

const { extractText, getDocumentProxy } = await import("unpdf");
const pdf = await getDocumentProxy(bytes);
const text = pdf.numPages > maxPages ? "" : (await extractText(pdf, { mergePages: true })).text;
parentPort.postMessage(used > maxMemory ? "" : String(text || "").slice(0, maxChars));
