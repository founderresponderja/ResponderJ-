/**
 * Espera antes de publicar, para a pessoa poder desfazer (22/12/2026).
 * Se a página fechar entretanto, envia logo. No telemóvel e no tablet também ao trocar de app ou bloquear o ecrã: com a
 * página escondida o temporizador para, e a resposta perdia-se sem aviso. No computador o temporizador continua noutro
 * separador, por isso espera os 30 s e o «Desfazer» fica à espera.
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
  win?: Pick<Window, 'addEventListener' | 'removeEventListener' | 'matchMedia'>;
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
  const touch = win.matchMedia('(pointer: coarse)').matches; // telemóvel ou tablet
  if (touch) doc.addEventListener('visibilitychange', onHide);
  win.addEventListener('pagehide', onLeave);
  refresh();
  return { cancel: () => { if (!done) stop(); }, now: () => finish(null) };
}

/**
 * Publicações à espera ou a sair, por avaliação. Ficam fora do ecrã: quem sai da Caixa de entrada e volta encontra o
 * botão «Publicar» parado, como o deixou, em vez de poder publicar a mesma resposta outra vez.
 */
let waiting: ReadonlyMap<number, DelayedPublish> = new Map();
const listeners = new Set<() => void>();
const change = (edit: (m: Map<number, DelayedPublish>) => void) => {
  const next = new Map(waiting);
  edit(next);
  waiting = next;
  listeners.forEach((f) => f());
};
export const waitingPublishes = {
  get: () => waiting,
  add: (reviewId: number, publish: DelayedPublish) => change((m) => m.set(reviewId, publish)),
  remove: (reviewId: number) => change((m) => m.delete(reviewId)),
  subscribe: (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; },
};
