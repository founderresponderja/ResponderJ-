// «Época» da conta: um número que muda sempre que a memória é apagada (lib/conta.ts). Um pedido
// guarda a época em que começou; se a conta mudou entretanto, a resposta não volta a pôr dados
// da conta antiga na memória (revisão do PR #163). Ficheiro à parte para não haver ciclo de
// imports entre conta.ts, inbox.ts e social.ts.
let epoca = 0;
export const epocaAtual = () => epoca;
export const novaEpoca = () => { epoca += 1; };
