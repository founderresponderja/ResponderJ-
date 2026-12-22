/**
 * Texto de fora (emails, formulários) → texto simples, numa só passagem: o tempo cresce com o tamanho do texto,
 * o que não acontecia com expressões regulares do tipo /<[^>]+>/ (tests/textos-grandes.test.ts).
 */

/** Maior HTML que se lê (um email normal tem menos de 100 KB; o resto é imagem ou lixo). */
export const MAX_HTML_CHARS = 500_000;

const BREAKS = new Set(["br", "/p"]);

/** Tira as etiquetas e os estilos. `<br>` e `</p>` passam a mudança de linha; as outras, a espaço. */
export function htmlToPlainText(html: unknown): string {
  const src = String(html ?? "").slice(0, MAX_HTML_CHARS);
  const lower = src.toLowerCase();
  const out: string[] = [];
  let at = 0;
  while (at < src.length) {
    const open = src.indexOf("<", at);
    const close = open === -1 ? -1 : src.indexOf(">", open + 1);
    if (close === -1) { out.push(src.slice(at)); break; } // sem mais etiquetas (ou «<» sem fecho: é texto)
    out.push(src.slice(at, open));
    const name = /^\/?[a-z0-9]*/.exec(lower.slice(open + 1, open + 12))![0];
    out.push(BREAKS.has(name) ? "\n" : " ");
    at = close + 1;
    if (name === "style" || name === "script") {
      const end = lower.indexOf(`</${name}`, at);
      at = end === -1 ? src.length : end;
    }
  }
  return out.join("").replace(/&nbsp;/g, " ").replace(/[ \t]+/g, " ").trim();
}

/** Tira as mudanças de linha do fim (sem voltar atrás em textos com muitas linhas vazias). */
export function trimEndLines(text: string): string {
  let end = text.length;
  while (end > 0 && (text[end - 1] === "\n" || text[end - 1] === "\r")) end--;
  return text.slice(0, end);
}
