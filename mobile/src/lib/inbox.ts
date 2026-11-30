// Caixa de entrada: tipos e regras partilhadas pelos ecrãs (RJ-11.3).
// As regras de publicação são as mesmas do site (shared/publish-modes.ts).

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
  establishment_name: string | null;
};

export type InboxPage = { items: InboxItem[]; page: number; pageSize: number; total: number };

export type Filtro = 'pending' | 'responded' | '';

export const NOMES_PLATAFORMA: Record<string, string> = {
  google: 'Google', facebook: 'Facebook', tripadvisor: 'TripAdvisor', booking: 'Booking', instagram: 'Instagram',
};

export const nomePlataforma = (p?: string | null) => NOMES_PLATAFORMA[String(p || '').toLowerCase()] || 'Manual';

const URL_ASSISTIDO: Record<string, string> = {
  tripadvisor: 'https://www.tripadvisor.com/Owners',
  booking: 'https://admin.booking.com/',
  google: 'https://business.google.com/reviews',
  facebook: 'https://www.facebook.com/',
};

export type ModoPublicacao = 'google' | 'facebook' | 'assisted';

/** Igual a publishModeFor do site: Google e Facebook sincronizados publicam pela API; o resto é assistido. */
export function modoPublicacao(platform?: string | null, externalId?: string | null): ModoPublicacao {
  const p = String(platform || '').toLowerCase();
  if (!externalId || String(externalId).startsWith('manual:')) return 'assisted';
  if (p === 'google' || p === 'facebook') return p;
  return 'assisted';
}

export const urlAssistido = (platform?: string | null) => URL_ASSISTIDO[String(platform || '').toLowerCase()] || 'https://www.google.com/';

export type Estado = 'por-responder' | 'rascunho' | 'aprovada' | 'publicada';

export function estadoDe(item: Pick<InboxItem, 'is_published' | 'external_response_text' | 'response_id' | 'approval_status'>): Estado {
  if (item.is_published || item.external_response_text) return 'publicada';
  if (!item.response_id) return 'por-responder';
  if (item.approval_status === 'approved' || item.approval_status === 'edited') return 'aprovada';
  return 'rascunho';
}

export const ROTULO_ESTADO: Record<Estado, string> = {
  'por-responder': 'Por responder',
  rascunho: 'Resposta por aprovar',
  aprovada: 'Aprovada, por publicar',
  publicada: 'Respondida',
};

/** «4 de 5 estrelas» para o leitor de ecrã; «★★★★☆» para o ecrã. */
export function estrelas(rating?: number | null): { visivel: string; falado: string } {
  const n = Math.max(0, Math.min(5, Math.round(Number(rating) || 0)));
  return { visivel: '★'.repeat(n) + '☆'.repeat(5 - n), falado: n ? `${n} de 5 estrelas` : 'sem classificação' };
}

export function dataCurta(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('pt-PT', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Guarda a última lista para o ecrã da avaliação abrir sem novo pedido. */
const cache = new Map<number, InboxItem>();
export const guardarItens = (items: InboxItem[]) => items.forEach((i) => cache.set(i.id, i));
export const itemEmCache = (id: number) => cache.get(id);
export const atualizarItem = (id: number, patch: Partial<InboxItem>) => {
  const cur = cache.get(id);
  if (cur) cache.set(id, { ...cur, ...patch });
};
