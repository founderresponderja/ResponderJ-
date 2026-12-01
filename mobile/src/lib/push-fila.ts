// Fila das operações com o token das notificações: correm uma de cada vez, pela ordem em que foram
// pedidas. Sem isto, o registo feito ao abrir a app podia chegar ao servidor depois de a pessoa
// desligar as notificações (ou sair da conta) e voltar a ligá-las sem ela querer.
export function criarFila() {
  let ultima: Promise<unknown> = Promise.resolve();
  return function emFila<T>(operacao: () => Promise<T>): Promise<T> {
    const proxima = ultima.then(operacao, operacao);
    ultima = proxima.catch(() => undefined);
    return proxima;
  };
}
