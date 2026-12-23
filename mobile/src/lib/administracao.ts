// Separadores «Saúde» e «Bugs» da conta de administração (folha 11, aprovada a 23/12/2026).
// Sem dependências nativas, para os testes em Node.
import { redesenharEcras } from './ecras';
import { localeAtual, t } from './i18n-core';

export type Gravidade = 'critical' | 'high' | 'medium' | 'low';
export type Bug = {
  id: number; reporterEmail: string; source: string; subject: string | null; aiSummary: string | null; severity: Gravidade;
  status: 'open' | 'in_progress' | 'resolved'; dueAt: string; createdAt: string; resolvedAt: string | null; assignedEmail?: string | null; attachments: number;
};
export type Evento = { id: number; type: string; details: Record<string, any> | null; createdAt: string; actorEmail: string | null };
export type BugAberto = Omit<Bug, 'attachments'> & {
  userId: number | null; description: string; assignedTo: number | null; attachments: { id: number; filename: string | null }[]; events: Evento[];
};

type Passagem = { at: string | null; ok: boolean; reason: 'ok' | 'failed' | 'late' | 'never'; error: string | null };
export type Saude = {
  at: string; problems: number; hourly: Passagem; nightly: Passagem;
  errors: { key: string; source: string; message: string; paths: number; path: string | null; count: number; lastSeen: string }[];
  connections: { ok: number; pending: number; platforms: string[]; failing: { id: number; platform: string; email: string | null; expired: boolean; lastSyncAt: string | null; error: string | null }[] };
};

/** Bugs por resolver: o número que o separador mostra. */
let porResolver = 0;
export const bugsPorResolver = () => porResolver;
export function definirBugsPorResolver(n: number): void {
  if (n === porResolver) return;
  porResolver = n;
  redesenharEcras();
}

const dias = (iso: string, agora: Date) => {
  const d = new Date(iso);
  return Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - new Date(agora.getFullYear(), agora.getMonth(), agora.getDate()).getTime()) / 864e5);
};
export const hora = (iso: string) => new Date(iso).toLocaleTimeString(localeAtual(), { hour: '2-digit', minute: '2-digit' });
export const diaMes = (iso: string) => new Date(iso).toLocaleDateString(localeAtual(), { day: '2-digit', month: '2-digit' });

/** «hoje às 09:00», «ontem às 22:01» ou «17/12». */
export function quando(iso: string, agora = new Date()): string {
  const d = dias(iso, agora);
  if (d === 0) return t(`hoje às ${hora(iso)}`, `today at ${hora(iso)}`, `hoy a las ${hora(iso)}`);
  if (d === -1) return t(`ontem às ${hora(iso)}`, `yesterday at ${hora(iso)}`, `ayer a las ${hora(iso)}`);
  return diaMes(iso);
}

export function prazo(b: Pick<Bug, 'dueAt' | 'status' | 'resolvedAt'>, agora = new Date()): { texto: string; passou: boolean } {
  if (b.status === 'resolved') return { texto: b.resolvedAt ? t(`Resolvido ${quando(b.resolvedAt, agora)}`, `Resolved ${quando(b.resolvedAt, agora)}`, `Resuelto ${quando(b.resolvedAt, agora)}`) : rotuloEstado('resolved'), passou: false };
  if (new Date(b.dueAt).getTime() < agora.getTime()) return { texto: t('Passou o prazo', 'Overdue', 'Fuera de plazo'), passou: true };
  const d = dias(b.dueAt, agora);
  const dia = d === 0 ? t('hoje', 'today', 'hoy') : d === 1 ? t('amanhã', 'tomorrow', 'mañana') : diaMes(b.dueAt);
  return { texto: t(`Prazo: ${dia}`, `Due: ${dia}`, `Plazo: ${dia}`), passou: false };
}

export const rotuloGravidade = (g: string) => ({
  critical: t('Gravidade crítica', 'Critical severity', 'Gravedad crítica'), high: t('Gravidade alta', 'High severity', 'Gravedad alta'),
  medium: t('Gravidade média', 'Medium severity', 'Gravedad media'), low: t('Gravidade baixa', 'Low severity', 'Gravedad baja'),
}[g] || g);
export const corGravidade = (g: string): 'perigo' | 'aviso' | 'textoSecundario' => (g === 'critical' || g === 'high' ? 'perigo' : g === 'medium' ? 'aviso' : 'textoSecundario');
const rotuloEstado = (e: string) => ({ open: t('Por tratar', 'To do', 'Por tratar'), in_progress: t('Em curso', 'In progress', 'En curso'), resolved: t('Resolvido', 'Resolved', 'Resuelto') }[e] || e);

/** «Por tratar», «Em curso · consigo» ou «Em curso · nome@exemplo.pt». */
export function estadoDoBug(b: { status: string; assignedEmail?: string | null }, eu?: string | null): string {
  if (b.status !== 'in_progress' || !b.assignedEmail) return rotuloEstado(b.status);
  const meu = !!eu && b.assignedEmail.toLowerCase() === eu.toLowerCase();
  return `${rotuloEstado(b.status)} · ${meu ? t('consigo', 'with you', 'con usted') : b.assignedEmail}`;
}
export const numeroDoBug = (id: number) => t(`Bug n.º ${id}`, `Bug no. ${id}`, `Error n.º ${id}`);
export const tituloDoBug = (b: { aiSummary: string | null; subject: string | null; id: number }) => b.aiSummary || b.subject || numeroDoBug(b.id);
export const imagens = (n: number) => (n === 1 ? t('1 imagem', '1 image', '1 imagen') : t(`${n} imagens`, `${n} images`, `${n} imágenes`));
export const vezes = (n: number) => (n === 1 ? t('1 vez', 'once', '1 vez') : t(`${n} vezes`, `${n} times`, `${n} veces`));

export function textoDoEvento(e: Evento): string {
  const d = e.details || {};
  const quem = e.actorEmail || '';
  switch (e.type) {
    case 'created': return t('Recebido', 'Received', 'Recibido');
    case 'classified': return d.ai ? t(`Classificado pela IA: ${rotuloGravidade(d.severity).toLowerCase()}`, `Classified by AI: ${rotuloGravidade(d.severity).toLowerCase()}`, `Clasificado por la IA: ${rotuloGravidade(d.severity).toLowerCase()}`) : rotuloGravidade(d.severity);
    case 'reclassified': return t(`Corrigido por ${quem}: ${rotuloGravidade(d.to?.severity).toLowerCase()}`, `Corrected by ${quem}: ${rotuloGravidade(d.to?.severity).toLowerCase()}`, `Corregido por ${quem}: ${rotuloGravidade(d.to?.severity).toLowerCase()}`);
    case 'email': return d.ok ? (d.kind === 'resolved' ? t('Email de resolução enviado', 'Resolution email sent', 'Email de resolución enviado') : t('Email de confirmação enviado', 'Confirmation email sent', 'Email de confirmación enviado')) : t('O email ao cliente não saiu', 'The email to the customer was not sent', 'El email al cliente no salió');
    case 'assigned': return t(`Fica com ${d.to || quem}`, `Taken by ${d.to || quem}`, `Lo lleva ${d.to || quem}`);
    case 'note': return `${quem}: ${d.note || ''}`;
    case 'status': return rotuloEstado(d.to);
    case 'resolved': return `${rotuloEstado('resolved')}${d.note ? `: ${d.note}` : ''}`;
    default: return e.type;
  }
}

/** O que dizer de uma passagem agendada, sempre com texto (a cor do ponto não chega). */
export function textoDaPassagem(p: Passagem): string {
  return { ok: t('Sem erros', 'No errors', 'Sin errores'), failed: t('Falhou', 'Failed', 'Falló'), late: t('Atrasada', 'Late', 'Con retraso'), never: t('Sem registo', 'No record', 'Sin registro') }[p.reason];
}
export const nomeDaPlataforma = (p: string) => p.charAt(0).toUpperCase() + p.slice(1);
export const coisasParaVer = (n: number) => (n === 0 ? t('Tudo a funcionar', 'Everything is working', 'Todo funciona') : n === 1 ? t('1 coisa para ver', '1 thing to check', '1 cosa por ver') : t(`${n} coisas para ver`, `${n} things to check`, `${n} cosas por ver`));

/** Email de quem ficou com o bug (o servidor só manda o número da conta; o email está no histórico). */
export const responsavel = (b: BugAberto | null): string | undefined =>
  b?.assignedTo ? [...b.events].reverse().find((e) => e.type === 'assigned')?.details?.to : undefined;
