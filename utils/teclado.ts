// RJ-A11Y.1 (WCAG 2.1.1, 2.4.3, 4.1.2): teclado nos grupos de separadores e de opções, e foco que não se perde.
import type { KeyboardEvent } from 'react';
import { focoPerdido } from '../hooks/useDialogA11y';

/** Posição seguinte num grupo com as setas, Home e End (null = outra tecla: não mexer). Dá a volta nas pontas. */
export function indiceComSetas(tecla: string, atual: number, total: number): number | null {
  if (total < 1) return null;
  switch (tecla) {
    case 'ArrowRight': case 'ArrowDown': return (atual + 1) % total;
    case 'ArrowLeft': case 'ArrowUp': return atual <= 0 ? total - 1 : atual - 1;
    case 'Home': return 0;
    case 'End': return total - 1;
    default: return null;
  }
}

/**
 * onKeyDown de cada botão com role="tab" ou role="radio": as setas mudam e escolhem, como o leitor de ecrã
 * anuncia ao utilizador. Usar com tabIndex={escolhido ? 0 : -1}, para o Tab entrar no grupo uma só vez.
 */
export function setasNoGrupo(e: KeyboardEvent<HTMLElement>) {
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  const grupo: Element | null = e.currentTarget.closest('[role="tablist"], [role="radiogroup"]');
  if (!grupo) return;
  const itens = Array.from(grupo.querySelectorAll('[role="tab"]:not([disabled]), [role="radio"]:not([disabled])')) as HTMLElement[];
  // Separadores na horizontal: as setas para cima e para baixo continuam a deslizar a página.
  if (grupo.getAttribute('role') === 'tablist' && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) return;
  const i = indiceComSetas(e.key, itens.indexOf(e.currentTarget), itens.length);
  if (i === null) return;
  e.preventDefault();
  itens[i].focus();
  itens[i].click();
}

/** O elemento com o foco já não serve: saiu da página, ficou escondido ou desativado (o navegador só o larga depois). */
function semFoco(ativo: Element | null): boolean {
  return focoPerdido(ativo, document.body, !!ativo && document.contains(ativo)) || !ativo!.getClientRects().length || ativo!.matches(':disabled');
}

/** Há uma janela aberta e este elemento está por trás dela. */
function atrasDeJanela(el: Element): boolean {
  const janelas = Array.from(document.querySelectorAll('[aria-modal="true"]'));
  return janelas.length > 0 && !janelas.some((j) => j.contains(el));
}

/** Leva o foco para algo novo que a pessoa tem de ver já (ex.: chave que só aparece uma vez), exceto por trás de uma janela. */
export function focarNovo(id: string) {
  requestAnimationFrame(() => {
    const el = document.getElementById(id);
    if (el && !atrasDeJanela(el)) el.focus();
  });
}

/**
 * Depois de uma ação que faz desaparecer (ou desativar) o botão com o foco: põe o foco no primeiro destino que
 * existir, mas só se ele se perdeu mesmo. Espera até 600 ms pelo novo ecrã e para logo que a pessoa vá para
 * outro sítio. Com uma janela aberta, nunca leva o foco para trás dela.
 */
export function recuperarFoco(...ids: string[]) {
  const inicio = document.activeElement;
  const fim = performance.now() + 600;
  const tentar = () => {
    const ativo = document.activeElement;
    if (semFoco(ativo)) {
      for (const id of ids) {
        const el = document.getElementById(id);
        if (!el || !el.getClientRects().length || el.matches(':disabled')) continue;
        if (atrasDeJanela(el)) return;
        el.focus();
        return;
      }
    } else if (ativo !== inicio) return;
    if (performance.now() < fim) requestAnimationFrame(tentar);
  };
  requestAnimationFrame(() => requestAnimationFrame(tentar));
}
