/**
 * Texto de fora (emails, formulários) → texto simples, numa só passagem: o tempo cresce com o tamanho do texto,
 * o que não acontecia com expressões regulares do tipo /<[^>]+>/ (tests/textos-grandes.test.ts).
 */

/** Maior HTML que se lê. Folgado: um email pode trazer imagens escritas dentro do HTML, antes do texto. */
export const MAX_HTML_CHARS = 5_000_000;

const BREAKS = new Set(["br", "/p"]);

/** Tira as etiquetas e os estilos. `<br>` e `</p>` passam a mudança de linha; as outras, a espaço. */
export function htmlToPlainText(html: unknown): string {
  const whole = String(html ?? "");
  const src = whole.slice(0, MAX_HTML_CHARS);
  // Só A-Z: o toLowerCase() do texto todo muda-lhe o tamanho («İ» passa a duas letras) e as posições deixavam de bater certo.
  const lower = src.replace(/[A-Z]+/g, (letters) => letters.toLowerCase());
  const out: string[] = [];
  let at = 0;
  while (at < src.length) {
    const open = src.indexOf("<", at);
    const close = open === -1 ? -1 : src.indexOf(">", open + 1);
    if (close === -1) { // sem mais etiquetas: «<» sem fecho é texto, a não ser que tenhamos sido nós a cortar a etiqueta a meio
      out.push(src.slice(at, whole.length > src.length && open !== -1 ? open : undefined));
      break;
    }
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
