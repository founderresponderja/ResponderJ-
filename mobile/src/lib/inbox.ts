// Caixa de entrada: tipos e regras partilhadas pelos ecrãs (RJ-11.3).
// As regras de publicação são as mesmas do site (shared/publish-modes.ts).
import { localeAtual, t } from './i18n-core';
import { epocaAtual } from './epoca-conta';


export type InboxItem = {
  id: number;
  platform: string;
  external_id: string | null;
  author_name: string | null;
  rating: number | null;
  review_text: string | null;
  review_date: string | null;
  external_response_text: string | null;
  response_id: number | null;
  response_text: string | null;
  is_published: boolean | null;
  approval_status: string | null;
  attempts_count: number | null;
  establishment_id?: number | null;
  establishment_name: string | null;
  /** RJ-16.2: «comentario» = comentário numa publicação do Instagram ou do Facebook. */
  kind?: 'avaliacao' | 'comentario' | null;
  post_context?: { id: string; text: string; permalink: string | null; date: string | null } | null;
};

export type InboxPage = { items: InboxItem[]; page: number; pageSize: number; total: number };

export type Filtro = 'pending' | 'responded' | '';

export const NOMES_PLATAFORMA: Record<string, string> = {
  google: 'Google', facebook: 'Facebook', tripadvisor: 'TripAdvisor', booking: 'Booking', instagram: 'Instagram',
  thefork: 'TheFork', airbnb: 'Airbnb', yelp: 'Yelp', uber_eats: 'Uber Eats', expedia: 'Expedia',
};

export const nomePlataforma = (p?: string | null) => NOMES_PLATAFORMA[String(p || '').toLowerCase()] || t('Manual', 'Manual', 'Manual');

const URL_ASSISTIDO: Record<string, string> = {
  tripadvisor: 'https://www.tripadvisor.com/Owners',
  booking: 'https://admin.booking.com/',
  google: 'https://business.google.com/reviews',
  facebook: 'https://www.facebook.com/',
  instagram: 'https://www.instagram.com/',
  thefork: 'https://www.theforkmanager.com/',
  airbnb: 'https://www.airbnb.com/hosting',
  yelp: 'https://biz.yelp.com/',
  uber_eats: 'https://merchants.ubereats.com/',
  expedia: 'https://apps.expediapartnercentral.com/',
};

export type ModoPublicacao = 'google' | 'facebook' | 'instagram' | 'assisted';

/** Igual a publishModeFor do site: Google e Facebook sincronizados publicam pela API; o resto é assistido. */
export function modoPublicacao(platform?: string | null, externalId?: string | null): ModoPublicacao {
  const p = String(platform || '').toLowerCase();
  if (!externalId || String(externalId).startsWith('manual:')) return 'assisted';
  if (p === 'google' || p === 'facebook' || p === 'instagram') return p; // instagram: comentários (RJ-16.2)
  return 'assisted';
}

export const urlAssistido = (platform?: string | null) => URL_ASSISTIDO[String(platform || '').toLowerCase()] || 'https://www.google.com/';

export type Estado = 'por-responder' | 'rascunho' | 'aprovada' | 'publicada';

/** Igual a shared/retirar-resposta.ts (a app não importa a pasta shared; um teste compara as duas).
 *  Só no Google e no Facebook, publicadas pela app. */
export function plataformaParaRetirar(item: Pick<InboxItem, 'platform' | 'external_id' | 'is_published' | 'response_id'>): 'google' | 'facebook' | 'instagram' | null {
  if (!item.is_published || !item.response_id) return null;
  const modo = modoPublicacao(item.platform, item.external_id);
  return modo === 'google' || modo === 'facebook' || modo === 'instagram' ? modo : null;
}

export function estadoDe(item: Pick<InboxItem, 'is_published' | 'external_response_text' | 'response_id' | 'approval_status'>): Estado {
  if (item.is_published || item.external_response_text) return 'publicada';
  if (!item.response_id) return 'por-responder';
  if (item.approval_status === 'approved' || item.approval_status === 'edited') return 'aprovada';
  return 'rascunho';
}

export const rotuloEstado = (e: Estado): string => ({
  'por-responder': t('Por responder', 'Awaiting reply', 'Por responder'),
  rascunho: t('Resposta por aprovar', 'Reply awaiting approval', 'Respuesta por aprobar'),
  aprovada: t('Aprovada, por publicar', 'Approved, not yet posted', 'Aprobada, por publicar'),
  publicada: t('Respondida', 'Replied', 'Respondida'),
})[e];

/** «4 de 5 estrelas» para o leitor de ecrã; «★★★★☆» para o ecrã. */
export function estrelas(rating?: number | null): { visivel: string; falado: string } {
  const n = Math.max(0, Math.min(5, Math.round(Number(rating) || 0)));
  return { visivel: '★'.repeat(n) + '☆'.repeat(5 - n), falado: n ? t(`${n} de 5 estrelas`, `${n} out of 5 stars`, `${n} de 5 estrellas`) : t('sem classificação', 'no rating', 'sin valoración') };
}

export function dataCurta(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(localeAtual(), { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Guarda a última lista para o ecrã da avaliação abrir sem novo pedido. */
const cache = new Map<number, InboxItem>();
/** Guarda na memória. `desde`: a época em que o pedido começou (lib/epoca-conta.ts); se a conta
 *  mudou entretanto, não guarda e devolve false. */
export const guardarItens = (items: InboxItem[], desde: number = epocaAtual()): boolean => {
  if (desde !== epocaAtual()) return false;
  items.forEach((i) => cache.set(i.id, i));
  return true;
};
export const itemEmCache = (id: number) => cache.get(id);
/** Apaga as avaliações em memória (ao mudar de conta: ver lib/conta.ts). */
export const limparAvaliacoes = () => cache.clear();
export const atualizarItem = (id: number, patch: Partial<InboxItem>) => {
  const cur = cache.get(id);
  if (cur) cache.set(id, { ...cur, ...patch });
};
