import { useEffect, useRef } from 'react';

/**
 * RJ-A11Y.1 — janelas (modais) usáveis com teclado e leitor de ecrã (WCAG 2.1.1, 2.1.2, 2.4.3, 4.1.2):
 * - o foco entra na janela quando abre e volta ao botão que a abriu quando fecha;
 * - Tab e Shift+Tab ficam dentro da janela;
 * - Escape fecha.
 * Uso: const ref = useDialogA11y(onClose); <div ref={ref} role="dialog" aria-modal="true" aria-labelledby="…">.
 */
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function focusableIn(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => !el.hasAttribute('aria-hidden'));
}

/** Para onde vai o foco com Tab/Shift+Tab dentro da janela (null = deixar o navegador tratar). */
export function nextFocusIndex(count: number, current: number, backwards: boolean): number | null {
  if (count === 0) return null;
  if (current === -1) return backwards ? count - 1 : 0;
  if (backwards && current === 0) return count - 1;
  if (!backwards && current === count - 1) return 0;
  return null;
}

type Caixa = { contains: (n: any) => boolean; getBoundingClientRect: () => { left: number; top: number; width: number; height: number } };

/**
 * A janela está tapada por OUTRA JANELA aberta (ex.: o ConsentGate, por cima, abriu antes)? Vê o que está no
 * centro dela. Outros elementos por cima (a janela da Sofia, toasts) não contam: a janela fica com o foco
 * (revisão do #171). Fora do ecrã ou sem resposta do navegador conta como não tapada (comportamento de sempre).
 */
export function estaTapada(root: Caixa, elementFromPoint: (x: number, y: number) => any, outras: { contains: (n: any) => boolean }[]): boolean {
  const r = root.getBoundingClientRect();
  if (!r.width || !r.height) return false;
  const topo = elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return !!topo && !root.contains(topo) && outras.some((j) => j !== root && j.contains(topo));
}

/** Janelas abertas, pela ordem em que abriram (para devolver o foco à que fica quando a de cima fecha). */
const abertas: HTMLElement[] = [];

/**
 * Ao fechar: volta ao elemento que tinha o foco antes de a janela abrir, se ainda existir e (havendo outras
 * janelas abertas) estiver dentro de uma delas, como um botão de uma janela que abriu esta por cima.
 */
export function podeVoltarA<J extends { contains: (n: any) => boolean }>(anterior: any, existe: boolean, restantes: J[]): boolean {
  if (!anterior || !existe) return false;
  return restantes.length === 0 || restantes.some((j) => j.contains(anterior));
}

/** A que janela devolver o foco quando uma fecha: a última ainda aberta, se o foco não estiver já numa. */
export function janelaParaFocar<J extends { contains: (n: any) => boolean }>(restantes: J[], ativo: any): J | null {
  if (!restantes.length || restantes.some((j) => j.contains(ativo))) return null;
  return restantes[restantes.length - 1];
}

export function useDialogA11y<T extends HTMLElement = HTMLDivElement>(onClose?: () => void, active = true) {
  const ref = useRef<T>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!active) return;
    const root = ref.current;
    if (!root) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const primeiro = () => focusableIn(root).find((el) => el.hasAttribute('autofocus')) || focusableIn(root)[0] || root;
    abertas.push(root);
    // Se abriu por baixo de outra janela já aberta, não lhe tira o foco (o Tab ficava preso por baixo).
    if (!estaTapada(root, (x, y) => document.elementFromPoint(x, y), abertas)) primeiro().focus({ preventScroll: true });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onCloseRef.current) {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const items = focusableIn(root);
      const idx = nextFocusIndex(items.length, items.indexOf(document.activeElement as HTMLElement), e.shiftKey);
      if (items.length === 0) { e.preventDefault(); return; }
      if (idx !== null) { e.preventDefault(); items[idx].focus(); }
    };
    root.addEventListener('keydown', onKey);
    return () => {
      root.removeEventListener('keydown', onKey);
      abertas.splice(abertas.indexOf(root), 1);
      const restantes = abertas.filter((j) => document.contains(j));
      if (podeVoltarA(previouslyFocused, !!previouslyFocused && document.contains(previouslyFocused), restantes)) {
        previouslyFocused!.focus({ preventScroll: true });
      }
      // Se ficou outra janela aberta (ex.: a de fim de teste por baixo do ConsentGate), o foco vai para ela.
      const seguinte = janelaParaFocar(restantes, document.activeElement);
      if (seguinte) (focusableIn(seguinte)[0] || seguinte).focus({ preventScroll: true });
    };
  }, [active]);

  return ref;
}
