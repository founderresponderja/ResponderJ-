// Sofia na app (maqueta 2C, aprovada a 23/12/2026 com a fotografia do site): os mesmos pedidos do site (/api/sofia/*).
// Sem dependências nativas, para os testes em Node.
import { redesenharEcras } from './ecras';
import { t } from './i18n-core';

export type Proposta = { kind: 'api' | 'navigate'; label: string; detail?: string; tab?: string };
export type Aviso = { id: string; level: 'info' | 'warning' | 'critical'; text: string; destination: string };
export type Fala = { id: number; de: 'pessoa' | 'sofia'; texto: string; propostas?: Proposta[]; erro?: boolean };

/** Conversa e avisos ficam só na memória: desaparecem ao fechar a app ou ao mudar de conta (lib/conta.ts). */
let conversa: Fala[] = [];
let aPensar = false;
let avisos: Aviso[] = [];
let lidos: string[] = [];
let proxima = 1;

export const conversaAtual = () => conversa;
export const novaFala = (f: Omit<Fala, 'id'>): Fala => ({ ...f, id: proxima++ });
export const aPensarAgora = () => aPensar;
/** A resposta pode chegar com o ecrã fechado, ou já noutra abertura: quem estiver aberto volta a desenhar-se. */
export function definirConversa(c: Fala[], pensar = false): void { conversa = c; aPensar = pensar; redesenharEcras(); }
export const avisosAtuais = () => avisos;
export const avisosPorLer = () => avisos.filter((a) => !lidos.includes(a.id)).length;
export function definirAvisos(a: Aviso[]): void {
  const mudou = a.length !== avisos.length || a.some((x, i) => x.id !== avisos[i].id || x.text !== avisos[i].text);
  // Um aviso que passou e voltou conta outra vez como por ler.
  lidos = lidos.filter((id) => a.some((x) => x.id === id));
  avisos = a;
  if (mudou) redesenharEcras();
}
export function marcarAvisosLidos(): void {
  if (!avisosPorLer()) return;
  lidos = avisos.map((a) => a.id);
  redesenharEcras();
}
export function limparSofia(): void { conversa = []; aPensar = false; avisos = []; lidos = []; }

/** O que segue com a pergunta: as últimas falas, sem as que falharam. */
export const historico = (c: Fala[]) => c.filter((f) => !f.erro).slice(-8).map((f) => ({ role: f.de === 'pessoa' ? 'user' : 'assistant', content: f.texto }));

export type Destino = { nome: string; rota?: string; site?: boolean; url?: string };
/** Para onde leva cada separador do site. O que a app não tem abre no site; no iPhone, os planos só se consultam (regra 3.1.1 da Apple). */
export function destinoDaSofia(tab: string | undefined, sistema: string): Destino | null {
  const site = (nome: string): Destino => ({ nome, site: true });
  switch (tab) {
    case 'inbox': return { nome: t('Caixa de entrada', 'Inbox', 'Bandeja de entrada'), rota: '/' };
    case 'platforms': return { nome: t('Plataformas', 'Platforms', 'Plataformas'), rota: '/platforms' };
    case 'business-profile': return { nome: t('Perfil do negócio', 'Business profile', 'Perfil del negocio'), rota: '/negocio' };
    case 'privacy': return { nome: t('Definições', 'Settings', 'Ajustes'), rota: '/settings' };
    case 'pricing': return sistema === 'ios' ? { nome: t('Definições', 'Settings', 'Ajustes'), rota: '/settings' } : site(t('Planos', 'Plans', 'Planes'));
    case 'team': return site(t('Equipa', 'Team', 'Equipo'));
    case 'agency': return site(t('Clientes da agência', 'Agency clients', 'Clientes de la agencia'));
    case 'analytics': return site(t('Análises', 'Analytics', 'Análisis'));
    case 'extension': return site(t('Extensão de Chrome', 'Chrome extension', 'Extensión de Chrome'));
    // Atualização de segurança. No iPhone falta o número da app na App Store: o aviso diz onde carregar.
    case 'update': return sistema === 'android' ? { nome: 'Play Store', url: 'https://play.google.com/store/apps/details?id=pt.responderja.app' } : null;
    case 'complaints': return site(t('Reclamações', 'Complaints', 'Reclamaciones'));
    default: return null;
  }
}
export const rotuloDestino = (d: Destino) => (d.site
  ? t(`Abrir ${d.nome} no site`, `Open ${d.nome} on the website`, `Abrir ${d.nome} en la web`)
  : t(`Abrir ${d.nome}`, `Open ${d.nome}`, `Abrir ${d.nome}`));

export const perguntas = () => [
  t('Que avaliações tenho por responder?', 'Which reviews do I still need to reply to?', '¿Qué reseñas tengo pendientes de responder?'),
  t('Quantas respostas me restam?', 'How many replies do I have left?', '¿Cuántas respuestas me quedan?'),
  t('Como ligo o Google?', 'How do I connect Google?', '¿Cómo conecto Google?'),
];
