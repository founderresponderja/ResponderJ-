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

/**
 * Depois de uma ação que faz desaparecer (ou desativar) o botão com o foco: põe o foco no primeiro destino que
 * existir, mas só se ele se perdeu mesmo. Se a pessoa já foi para outro sítio, não lhe tira o foco.
 */
export function recuperarFoco(...ids: string[]) {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const ativo = document.activeElement;
    if (!focoPerdido(ativo, document.body, !!ativo && document.contains(ativo))) return;
    for (const id of ids) {
      const el = document.getElementById(id);
      if (el && el.offsetParent !== null && !(el as HTMLButtonElement).disabled) { el.focus({ preventScroll: false }); return; }
    }
  }));
}
