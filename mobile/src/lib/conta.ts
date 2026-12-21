// Dados de uma conta guardados na memória da app (avaliações e gerações do Social, para os ecrãs
// abrirem sem novo pedido). Têm de desaparecer quando a conta muda: sem isto, num telemóvel com
// duas contas, a segunda podia abrir uma avaliação da primeira (revisão do PR #161).
import { novaEpoca } from './epoca-conta';
import { limparAvaliacoes } from './inbox';
import { limparGeracoes } from './social';
import { apagarGuardado } from './sem-rede';

export function limparDadosDaConta(): void {
  novaEpoca(); // pedidos da conta antiga que ainda estejam a correr já não guardam nada
  limparAvaliacoes();
  limparGeracoes();
  apagarGuardado(); // avaliações guardadas no telemóvel para abrir sem rede
}

/**
 * Decide se a memória tem de ser apagada. `anterior` é a conta que estava (undefined = a app
 * acabou de abrir). Apaga-se ao sair, ao entrar noutra conta e quando a sessão expira.
 */
export function contaMudou(anterior: string | null | undefined, atual: string | null | undefined): boolean {
  if (anterior === undefined) return false;
  return (anterior ?? null) !== (atual ?? null);
}
