import React from 'react';
import { useDialogA11y } from '../../hooks/useDialogA11y';

/**
 * Painel de uma janela modal (RJ-A11Y.1): papel de diálogo, título anunciado pelo leitor de ecrã,
 * foco preso dentro da janela e Escape para fechar (sem onClose, Escape não fecha: ex. termos obrigatórios).
 * Não muda o aspeto: recebe as mesmas classes do <div> que substitui.
 */
type Props = React.HTMLAttributes<HTMLDivElement> & { onClose?: () => void; labelledBy?: string };

export default function DialogPanel({ onClose, labelledBy, children, ...rest }: Props) {
  const ref = useDialogA11y<HTMLDivElement>(onClose);
  return (
    <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={labelledBy} tabIndex={-1} {...rest} className={`${rest.className || ''} outline-none`}>
      {children}
    </div>
  );
}
