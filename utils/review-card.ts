// RJ-16.1: cartão da avaliação (estrelas, frase e assinatura) desenhado no browser, sem custo de IA.
// Cores do site: petróleo 700 de fundo, ouro 500 nas estrelas.
export type CardInput = { rating: number; quote: string; signature: string; logo?: HTMLImageElement | null };

export const CARD_SIZE = 1080;
const FUNDO = '#0C4E54';
const OURO = '#E39A1F';
const TEXTO = '#FFFFFF';
const SECUNDARIO = '#C9D6D7';

/** Parte o texto em linhas que cabem na largura. */
export function wrapLines(measure: (s: string) => number, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (measure(next) <= maxWidth || !line) line = next;
    else { lines.push(line); line = w; }
  }
  if (line) lines.push(line);
  return lines;
}

export function drawReviewCard(canvas: HTMLCanvasElement, input: CardInput, fontFamily = 'system-ui, sans-serif') {
  const S = CARD_SIZE;
  canvas.width = S; canvas.height = S;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const pad = 96;
  ctx.fillStyle = FUNDO;
  ctx.fillRect(0, 0, S, S);

  // Estrelas
  const n = Math.max(0, Math.min(5, Math.round(input.rating)));
  ctx.font = `64px ${fontFamily}`;
  ctx.fillStyle = OURO;
  ctx.textBaseline = 'top';
  ctx.fillText('★'.repeat(n), pad, pad);

  // Frase, do maior tamanho que caiba (até 8 linhas)
  const quote = `“${input.quote}”`;
  let size = 72;
  let lines: string[] = [];
  for (; size >= 36; size -= 4) {
    ctx.font = `${size}px ${fontFamily}`;
    lines = wrapLines((s) => ctx.measureText(s).width, quote, S - pad * 2);
    if (lines.length * size * 1.3 <= S - pad * 2 - 260) break;
  }
  ctx.fillStyle = TEXTO;
  const lh = size * 1.3;
  const top = (S - lines.length * lh) / 2;
  lines.forEach((l, i) => ctx.fillText(l, pad, top + i * lh));

  // Assinatura e logótipo
  ctx.font = `34px ${fontFamily}`;
  ctx.fillStyle = SECUNDARIO;
  ctx.textBaseline = 'bottom';
  const sig = wrapLines((s) => ctx.measureText(s).width, input.signature, S - pad * 2 - (input.logo ? 140 : 0));
  sig.slice(0, 2).forEach((l, i, arr) => ctx.fillText(l, pad, S - pad - (arr.length - 1 - i) * 44));
  if (input.logo) {
    const L = 112;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect?.(S - pad - L, S - pad - L, L, L, 20);
    ctx.clip();
    ctx.drawImage(input.logo, S - pad - L, S - pad - L, L, L);
    ctx.restore();
  }
}
