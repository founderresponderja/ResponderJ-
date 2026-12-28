import React, { lazy } from 'react';

/**
 * Página carregada em diferido que também se pode carregar antes de mostrar o site (`load`). Com o `lazy` simples, quem abria
 * /terms via o texto certo (o HTML da compilação), depois a página inicial, depois «A carregar…» e só então o texto outra vez.
 */
export function lazyPage<P extends object>(importPage: () => Promise<{ default: React.ComponentType<P> }>) {
  let Ready: React.ComponentType<P> | null = null;
  const Later = lazy(importPage) as unknown as React.ComponentType<P>;
  const Page = (props: P) => (Ready ? <Ready {...props} /> : <Later {...props} />);
  return Object.assign(Page, { load: async () => { Ready = (await importPage()).default; } });
}
