// Carrossel do Instagram: aviso de deslizar na legenda (usado no ecrã e no servidor).

/** «Deslize para ver mais ➜», na língua do post. */
export function swipeHint(language: string): string {
  if (language.startsWith("pt")) return "Deslize para ver mais ➜";
  if (language === "es") return "Deslice para ver más ➜";
  if (language === "fr") return "Faites défiler pour voir plus ➜";
  if (language === "de") return "Wischen für mehr ➜";
  if (language === "it") return "Scorri per vedere di più ➜";
  return "Swipe to see more ➜";
}

/** Põe o aviso de deslizar antes das hashtags (ou no fim), uma só vez. */
export function withSwipeHint(caption: string, language: string): string {
  const hint = swipeHint(language);
  const text = String(caption || "");
  if (text.includes("➜")) return text;
  const lines = text.split("\n");
  const tagLine = lines.findIndex((l) => /^\s*#\w/.test(l));
  if (tagLine === -1) return `${text.trimEnd()}\n\n${hint}`.trimStart();
  const before = lines.slice(0, tagLine).join("\n").trimEnd();
  return `${before}\n\n${hint}\n\n${lines.slice(tagLine).join("\n")}`.trimStart();
}

// ---- Ordem das imagens (ecrã) ------------------------------------------------------------------

/** Move a imagem da posição `pos` uma casa para a esquerda (-1) ou direita (+1). */
export function moveSlide(order: number[], pos: number, dir: -1 | 1): number[] {
  const to = pos + dir;
  if (pos < 0 || pos >= order.length || to < 0 || to >= order.length) return order;
  const next = [...order];
  [next[pos], next[to]] = [next[to], next[pos]];
  return next;
}

/** Retira a imagem da posição `pos` (fica sempre pelo menos 1). */
export function removeSlide(order: number[], pos: number): number[] {
  if (order.length <= 1 || pos < 0 || pos >= order.length) return order;
  return order.filter((_, i) => i !== pos);
}

/** Nome de cada ficheiro no ZIP, pela ordem do carrossel: «base-01.png», «base-02.png»… */
export function carouselFileName(base: string, position: number, ext: string): string {
  return `${base}-${String(position + 1).padStart(2, "0")}.${ext}`;
}

// ---- Imagens quando a IA está sobrecarregada ----------------------------------------------------

/** Vezes que o ecrã pede a mesma imagem quando a IA não tem capacidade (o servidor já espera até meio minuto em cada uma). */
export const BUSY_ROUNDS = 3;

/**
 * Pede uma imagem e, se a IA estiver sobrecarregada (503), volta a pedir a mesma em vez de passar à seguinte: a 24/12/2026 as
 * que faltavam eram pedidas todas em poucos segundos e recusadas em cadeia. `alive` falso: a pessoa saiu, pára.
 */
export async function insistWhileBusy<T>(ask: () => Promise<T>, isBusy: (e: unknown) => boolean, alive: () => boolean): Promise<T> {
  for (let round = 1; ; round++) {
    try { return await ask(); } catch (e) {
      if (!isBusy(e) || round >= BUSY_ROUNDS || !alive()) throw e;
    }
  }
}
