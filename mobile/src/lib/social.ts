// Redes sociais na app (maqueta aprovada a 30/11/2026): os mesmos pedidos do site (/api/social/*).
// Sem dependências nativas, para os testes em Node.
import { localeAtual, t } from './i18n-core';
import { epocaAtual } from './epoca-conta';

/** google_business: Perfil da Empresa no Google (só nos posts feitos a partir de avaliações, RJ-16.1). */
export type Rede = 'linkedin' | 'twitter' | 'instagram' | 'facebook' | 'tiktok' | 'google_business';
export type Rascunho = { platform: Rede; label: string; content: string; imagePrompt: string; imageDescription?: string; aspectRatio: string; truncated: boolean };
/** Cartão da avaliação (RJ-16.1): estrelas, frase e assinatura; desenhado na app, sem custo de IA. */
export type Cartao = { rating: number; quote: string; signature: string; logo?: string | null };
export type Geracao = { id: number; idea: string; tone: string; language: string; createdAt: string; drafts: Rascunho[]; cartao?: Cartao };
export type Uso = { used: number; limit: number; remaining: number; periodStart: string };
export type ImagemGerada = { id: number; imageUrl: string; altText: string };

/** Limites de caracteres de cada rede (iguais ao site). */
export const MAX_CARACTERES: Record<Rede, number> = { linkedin: 3000, twitter: 280, instagram: 2200, facebook: 5000, tiktok: 2200, google_business: 1500 };
export const IDEIA_MAX = 1000;

/** Instagram primeiro, como no site e na maqueta. */
export const ORDEM_REDES: Rede[] = ['instagram', 'facebook', 'google_business', 'linkedin', 'twitter', 'tiktok'];
export const ordenar = (drafts: Rascunho[]) =>
  [...drafts].sort((a, b) => ORDEM_REDES.indexOf(a.platform) - ORDEM_REDES.indexOf(b.platform));

/** Os 3 primeiros aparecem logo; os outros ficam em «Mais…» (maqueta A). */
export const tons = () => [
  { valor: 'warm', rotulo: t('Próximo e caloroso', 'Friendly and warm', 'Cercano y cálido') },
  { valor: 'professional', rotulo: t('Profissional', 'Professional', 'Profesional') },
  { valor: 'humorous', rotulo: t('Divertido', 'Fun', 'Divertido') },
  { valor: 'inspirational', rotulo: t('Inspirador', 'Inspiring', 'Inspirador') },
  { valor: 'educational', rotulo: t('Informativo', 'Informative', 'Informativo') },
  { valor: 'urgent', rotulo: t('Urgente', 'Urgent', 'Urgente') },
  { valor: 'controversial', rotulo: t('Provocador', 'Provocative', 'Provocador') },
];

export const linguas = () => [
  { valor: 'pt-PT', rotulo: 'Português (Portugal)' },
  { valor: 'en', rotulo: 'English' },
  { valor: 'es', rotulo: 'Español' },
  { valor: 'pt-BR', rotulo: 'Português (Brasil)' },
  { valor: 'fr', rotulo: 'Français' },
  { valor: 'de', rotulo: 'Deutsch' },
  { valor: 'it', rotulo: 'Italiano' },
];

/** Língua dos textos por omissão: a da app (pt-PT, en ou es). */
export const linguaPorOmissao = (lingua: 'pt' | 'en' | 'es') => (lingua === 'pt' ? 'pt-PT' : lingua);

/** O plano Gratuito não tem redes sociais (RJ-13.7). */
export const foraDoPlano = (u: Uso | null) => u?.limit === 0;

/** «14 de 20 gerações este mês»; sem limite ou fora do plano, nada. */
export function textoUso(u: Uso | null): string | undefined {
  if (!u || u.limit <= 0) return undefined;
  return t(`${u.used} de ${u.limit} gerações este mês`, `${u.used} of ${u.limit} generations this month`, `${u.used} de ${u.limit} generaciones este mes`);
}

export const limiteAtingido = (u: Uso | null) => !!u && u.limit !== -1 && u.used >= u.limit;

/** Dia em que o contador volta ao início (1.º dia do mês seguinte, UTC, como no servidor). */
export function proximoMes(periodStart: string): string {
  const d = new Date(periodStart);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)).toLocaleDateString(localeAtual(), { day: 'numeric', month: 'long', timeZone: 'UTC' });
}

/** O servidor devolve «/api/social/images/…»; a app precisa do endereço completo. */
export function urlAbsoluta(caminho: string, apiUrl: string): string {
  if (/^https?:\/\//i.test(caminho)) return caminho;
  const origem = apiUrl.replace(/\/api\/?$/, '').replace(/\/$/, '');
  return `${origem}${caminho.startsWith('/') ? '' : '/'}${caminho}`;
}

/** Texto e imagem passam do ecrã de criação para o do post sem novo pedido. */
const geracoes = new Map<number, Geracao>();
/** Guarda na memória; com `desde` (época em que o pedido começou), só se a conta não mudou. */
export const guardarGeracao = (g: Geracao, desde: number = epocaAtual()): boolean => {
  if (desde !== epocaAtual()) return false;
  geracoes.set(g.id, g);
  return true;
};
export const geracaoEmCache = (id: number) => geracoes.get(id);
/** Apaga as gerações em memória (ao mudar de conta: ver lib/conta.ts). */
export const limparGeracoes = () => geracoes.clear();
