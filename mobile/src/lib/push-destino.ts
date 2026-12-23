// RJ-11.4: para onde vai quem toca numa notificação. O servidor só manda `reviewId` quando há uma
// avaliação nova (server/services/push-logic.ts); com várias, abre a Caixa de entrada.
export function destinoDaNotificacao(data: unknown): string {
  const d = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  const id = Number(d.reviewId);
  if (d.screen === 'inbox' && Number.isInteger(id) && id > 0) return `/review/${id}`;
  // Lembrete do calendário do Social: abre o separador Redes sociais da app.
  if (d.screen === 'social') return '/social';
  // Administração: um bug novo abre esse bug; um problema de saúde abre o primeiro separador («Saúde»).
  const bug = Number(d.incidentId);
  if (d.screen === 'bugs') return Number.isInteger(bug) && bug > 0 ? `/bug/${bug}` : '/bugs';
  return '/';
}

export function avisoDaAdministracao(data: unknown): boolean {
  const s = (data && typeof data === 'object' ? data as Record<string, unknown> : {}).screen;
  return s === 'bugs' || s === 'saude';
}
