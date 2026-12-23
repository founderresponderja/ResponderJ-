/** Muda de página sem recarregar o site: a língua e o modo escolhidos ficam, mesmo sem o consentimento «Funcionais». O App ouve «popstate». */
export function navegar(caminho: string) {
  window.history.pushState({}, '', caminho);
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo({ top: 0, behavior: 'instant' });
}
