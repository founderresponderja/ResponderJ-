/**
 * Registo de grupos de rotas sem falhas escondidas (RJ-0.1).
 *
 * Antes, as últimas rotas (faturação, caixa de entrada, avaliações, erros…) eram registadas dentro de
 * um só try/catch que só escrevia «Algumas rotas administrativas não foram carregadas.». Se a
 * primeira falhasse, todas as seguintes ficavam por registar sem ninguém saber.
 * Agora cada grupo é registado à parte: uma falha não impede os outros e fica nos registos da
 * Vercel e na Saúde técnica.
 */
export type RouteGroup = { name: string; register: () => unknown | Promise<unknown> };
export type RouteFailure = { name: string; message: string };

export async function registerRouteGroups(
  groups: RouteGroup[],
  report: (failure: RouteFailure) => void,
): Promise<RouteFailure[]> {
  const failures: RouteFailure[] = [];
  for (const g of groups) {
    try {
      await g.register();
    } catch (error: any) {
      const failure = { name: g.name, message: String(error?.message || error).slice(0, 500) };
      failures.push(failure);
      try { report(failure); } catch { /* o aviso não pode impedir o arranque */ }
    }
  }
  return failures;
}
