// Separador «Plataformas» e escolha do local (maqueta 4, aprovada a 23/12/2026). Sem dependências nativas, para os testes em Node.
import { hora, diaMes } from './administracao';
import { redesenharEcras } from './ecras';
import { epocaAtual } from './epoca-conta';
import { t } from './i18n-core';

/** Local do Google ou página do Facebook por escolher. `usedBy`: outro negócio da conta já o tem. */
export type Opcao = { id: string; name: string; usedBy?: string };
export type Ligacao = { connected: boolean; status: string; lastSyncAt?: string | null; pageName?: string | null; available?: boolean; pages?: Opcao[] };
export type ComLigacao = 'google' | 'facebook';
export type Estado = Record<ComLigacao, Ligacao>;

/** Onde o negócio vai no endereço. Sem negócio escolhido, o servidor usa o único da conta. */
export const doNegocio = (id: number | null) => (id ? `?establishmentId=${id}` : '');

export const porEscolher = (l?: Ligacao) => l?.status === 'pending_location' || l?.status === 'pending_page';
export function estadoDaLigacao(l?: Ligacao): { texto: string; cor: 'sucesso' | 'perigo' | 'aviso' | 'textoSecundario' } {
  if (!l) return { texto: t('A verificar…', 'Checking…', 'Comprobando…'), cor: 'textoSecundario' };
  if (l.connected) return { texto: t('Ligada', 'Connected', 'Conectada'), cor: 'sucesso' };
  if (l.status === 'expired') return { texto: t('Ligação expirada', 'Connection expired', 'Conexión caducada'), cor: 'perigo' };
  if (l.status === 'pending_location') return { texto: t('Falta escolher o local', 'Location not chosen', 'Falta elegir la ubicación'), cor: 'aviso' };
  if (l.status === 'pending_page') return { texto: t('Falta escolher a página', 'Page not chosen', 'Falta elegir la página'), cor: 'aviso' };
  return { texto: t('Não ligada', 'Not connected', 'No conectada'), cor: 'textoSecundario' };
}

/** «22/12, 22:04» */
export const diaEHora = (iso: string) => (Number.isNaN(new Date(iso).getTime()) ? '' : `${diaMes(iso)}, ${hora(iso)}`);

const naoLigou = () => t('Não foi possível ligar esta plataforma.', 'Could not connect this platform.', 'No se pudo conectar esta plataforma.');
/** O que dizer quando a autorização acaba sem ligação feita. Nulo: ligou, ou falta só escolher. */
export function erroAoLigar(status: string): string | null {
  switch (status) {
    case 'connected': case 'choose_page': case 'choose_location': return null;
    case 'no_pages': return t('Esta conta do Facebook não gere nenhuma página.', 'This Facebook account does not manage any page.', 'Esta cuenta de Facebook no gestiona ninguna página.');
    case 'no_locations': return t('Esta conta do Google não gere nenhum Perfil da Empresa.', 'This Google account does not manage any Business Profile.', 'Esta cuenta de Google no gestiona ningún Perfil de Empresa.');
    case 'location_in_use': return t('Os locais desta conta do Google já estão ligados a outros negócios seus.', 'The locations in this Google account are already connected to other businesses of yours.', 'Las ubicaciones de esta cuenta de Google ya están conectadas a otros negocios suyos.');
    default: return naoLigou();
  }
}

export const avaliacoesNovas = (n: number) => (n === 0 ? t('Sem avaliações novas.', 'No new reviews.', 'Sin reseñas nuevas.')
  : n === 1 ? t('1 avaliação nova na Caixa de entrada.', '1 new review in the Inbox.', '1 reseña nueva en la Bandeja.')
  : t(`${n} avaliações novas na Caixa de entrada.`, `${n} new reviews in the Inbox.`, `${n} reseñas nuevas en la Bandeja.`));

/** Redes sociais: nenhuma deixa publicar em nome dos clientes antes de aprovar a app. */
export const redes = (): { nome: string; detalhe?: string }[] => [
  { nome: 'Instagram', detalhe: t('Liga-se pela página do Facebook.', 'Connects through your Facebook page.', 'Se conecta por la página de Facebook.') },
  { nome: 'Facebook', detalhe: t('Liga-se à sua página.', 'Connects to your page.', 'Se conecta a su página.') },
  { nome: 'LinkedIn', detalhe: t('Página da empresa.', 'Company page.', 'Página de la empresa.') },
  { nome: 'X' },
  { nome: 'TikTok' },
];

/**
 * Recados para o bloco de um negócio em «Plataformas»: chegam de «Escolha o local» e do regresso da autorização, às vezes já com
 * outro negócio à vista. Só o negócio a que se destinam os lê, uma vez, e nunca depois de a conta mudar.
 */
export type Pedido = { acao: 'importar' | 'ligar' | 'atualizar'; negocio: number | null } | { acao: 'erro'; negocio: number | null; texto: string };
let pedidos: { pedido: Pedido; epoca: number }[] = [];
export function pedir(pedido: Pedido): void { pedidos.push({ pedido, epoca: epocaAtual() }); redesenharEcras(); }
export function tirarPedido(negocio: number | null): Pedido | null {
  pedidos = pedidos.filter((p) => p.epoca === epocaAtual());
  const i = pedidos.findIndex((p) => p.pedido.negocio === negocio);
  return i < 0 ? null : pedidos.splice(i, 1)[0].pedido;
}
