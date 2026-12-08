/**
 * Só a resposta do pedido mais recente conta. Quando os filtros mudam depressa (abrir uma
 * avaliação e voltar a «Todas», ou trocar de cliente), um pedido antigo e mais lento chegava
 * depois e apagava o resultado certo (revisão Graphify do #127, 08/12/2026).
 */
export function createLatestGuard() {
  let latest = 0;
  return {
    /** Marca o início de um pedido e devolve o seu número. */
    start(): number {
      latest += 1;
      return latest;
    },
    /** true se nenhum pedido começou depois deste. */
    isLatest(id: number): boolean {
      return id === latest;
    },
  };
}
