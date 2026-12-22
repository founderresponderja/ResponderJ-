/**
 * Espera antes de publicar, para a pessoa poder desfazer (22/12/2026).
 * Se sair da página entretanto (fechar, trocar de app, bloquear o telemóvel), envia logo: com a página
 * escondida o temporizador para, e a resposta perdia-se sem aviso.
 */
export interface DelayedPublish {
  /** Desfazer: não chega a enviar. */
  cancel: () => void;
  /** Envia já (por exemplo, quando se publica outra a seguir). */
  now: () => void;
}

export function publishAfterDelay<H>({ delayMs, prepare, send, doc = document, win = window }: {
  delayMs: number;
  /** Cabeçalhos da sessão. Pedidos já e de 10 em 10 s: ao sair da página não há tempo de os pedir, e a sessão dura 1 minuto. */
  prepare: () => Promise<H>;
  /** `ready` só vem preenchido quando a pessoa está a sair da página: o pedido tem de sair sem esperar por nada. */
  send: (ready: H | null) => void;
  doc?: Pick<Document, 'visibilityState' | 'addEventListener' | 'removeEventListener'>;
  win?: Pick<Window, 'addEventListener' | 'removeEventListener'>;
}): DelayedPublish {
  let ready: H | null = null;
  let done = false;
  const refresh = () => { prepare().then((h) => { ready = h; }, () => { /* fica o anterior */ }); };
  const stop = () => {
    done = true;
    clearTimeout(timer);
    clearInterval(keepFresh);
    doc.removeEventListener('visibilitychange', onHide);
    win.removeEventListener('pagehide', onLeave);
  };
  const finish = (headers: H | null) => { if (!done) { stop(); send(headers); } };
  const onLeave = () => finish(ready);
  const onHide = () => { if (doc.visibilityState === 'hidden') onLeave(); };
  const timer = setTimeout(() => finish(null), delayMs);
  const keepFresh = setInterval(refresh, 10_000);
  doc.addEventListener('visibilitychange', onHide);
  win.addEventListener('pagehide', onLeave);
  refresh();
  return { cancel: () => { if (!done) stop(); }, now: () => finish(null) };
}
