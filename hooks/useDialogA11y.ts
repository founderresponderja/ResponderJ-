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

export function useDialogA11y<T extends HTMLElement = HTMLDivElement>(onClose?: () => void, active = true) {
  const ref = useRef<T>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!active) return;
    const root = ref.current;
    if (!root) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const first = focusableIn(root).find((el) => el.hasAttribute('autofocus')) || focusableIn(root)[0];
    (first || root).focus({ preventScroll: true });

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
      if (previouslyFocused && document.contains(previouslyFocused)) previouslyFocused.focus({ preventScroll: true });
    };
  }, [active]);

  return ref;
}
