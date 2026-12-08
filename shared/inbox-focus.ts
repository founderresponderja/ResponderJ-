/**
 * Em que cliente (negócio) a Caixa de entrada deve abrir uma avaliação pedida por Plataformas.
 * - sem negócio conhecido, ou já no certo: fica como está;
 * - negócio de um cliente da agência: muda para esse cliente;
 * - outro negócio (o da própria conta): mostra todos os negócios (null), onde a avaliação aparece.
 * Antes, a caixa ficava filtrada pelo cliente escolhido e a avaliação de outro cliente abria vazia.
 */
export function clientForReview(
  currentClientId: number | null,
  reviewEstablishmentId: number | null,
  agencyClientIds: readonly number[],
): number | null {
  if (reviewEstablishmentId == null || reviewEstablishmentId === currentClientId) return currentClientId;
  return agencyClientIds.includes(reviewEstablishmentId) ? reviewEstablishmentId : null;
}
