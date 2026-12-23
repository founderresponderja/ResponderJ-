// Dados de uma conta guardados na memória da app (avaliações e gerações do Social, para os ecrãs
// abrirem sem novo pedido). Têm de desaparecer quando a conta muda: sem isto, num telemóvel com
// duas contas, a segunda podia abrir uma avaliação da primeira (revisão do PR #161).
import { definirBugsPorResolver } from './administracao';
import { definirDemo, type Demo } from './demo';
import { novaEpoca } from './epoca-conta';
import { limparAvaliacoes } from './inbox';
import { limparGeracoes } from './social';
import { limparSofia } from './sofia';
import { apagarGuardado } from './sem-rede';

/** Entra numa conta de demonstração, ou sai dela (null): nada de uma conta passa para a outra. */
export function mudarDemo(d: Demo | null): void {
  limparDadosDaConta();
  definirDemo(d);
}

export function limparDadosDaConta(): void {
  definirDemo(null);
  novaEpoca(); // pedidos da conta antiga que ainda estejam a correr já não guardam nada
  limparAvaliacoes();
  limparGeracoes();
  definirBugsPorResolver(0);
  limparSofia();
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
