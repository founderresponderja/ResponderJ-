// RJ-13.1 / RJ-13.2: caixa de reclamações (Livro de Reclamações Eletrónico e Portal da Queixa).
// Maqueta aprovada a 08/12/2026: o negócio cria UMA regra no seu email (Gmail, Outlook, Microsoft 365,
// Sapo…) que reencaminha os avisos para um endereço único; a IA lê os dados do consumidor, a resposta
// sai da app (email com prova de envio, ou carta em PDF) e as folhas em papel entram por fotografia.
import React, { useCallback, useEffect, useState } from 'react';
import { useT, useLang, localeOf } from '../utils/i18n';
import { AlertTriangle, CheckCircle2, Clock, Lock, Plus, RefreshCw } from 'lucide-react';
import { useAuth } from '@clerk/clerk-react';
import { buildAuthHeaders } from '../utils/api';
import { notifyError, notifySuccess } from '../utils/notify';
import ComplaintsConnection, { type ConnectionInfo } from './ComplaintsConnection';
import ComplaintDetail, { type ComplaintItem, type Source, type Status } from './ComplaintDetail';
import PaperComplaintDialog from './PaperComplaintDialog';

type T = (pt: string, en: string, es: string) => string;
// Livro de Reclamações e Portal da Queixa são nomes próprios (plataformas portuguesas): não se traduzem.
const sourceLabel = (t: T): Record<Source, string> => ({
  livro_reclamacoes: 'Livro de Reclamações',
  portal_queixa: 'Portal da Queixa',
  outro: t('Outra reclamação', 'Other complaint', 'Otra reclamación'),
  confirmacao_reencaminhamento: t('Confirmação do Gmail', 'Gmail confirmation', 'Confirmación de Gmail'),
  teste_ligacao: t('Teste da ligação', 'Connection test', 'Prueba de conexión'),
  livro_papel: t('Folha em papel', 'Paper sheet', 'Hoja en papel'),
});
const SOURCE_URL: Partial<Record<Source, string>> = {
  livro_reclamacoes: 'https://www.livroreclamacoes.pt/entrar',
  portal_queixa: 'https://portaldaqueixa.com',
};
const statusLabel = (t: T): Record<Status, string> => ({
  nova: t('Nova', 'New', 'Nueva'), em_resposta: t('Em resposta', 'Replying', 'En respuesta'),
  respondida: t('Respondida', 'Answered', 'Respondida'), arquivada: t('Arquivada', 'Archived', 'Archivada'),
});

const makeFormatDate = (locale: string) => (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' }) : '';

function DeadlineBadge({ item }: { item: ComplaintItem }) {
  const t = useT();
  if (item.status === 'respondida') return <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full"><CheckCircle2 size={12} aria-hidden /> {t('Respondida', 'Answered', 'Respondida')}</span>;
  if (item.kind !== 'reclamacao' && item.status !== 'arquivada') return <span className="text-xs font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">{t('Sem prazo', 'No deadline', 'Sin plazo')}</span>;
  if (item.status === 'arquivada' || item.businessDaysLeft === null) return <span className="text-xs text-slate-500">{statusLabel(t)[item.status]}</span>;
  const left = item.businessDaysLeft;
  const label = left <= 0 ? t('Prazo ultrapassado', 'Deadline passed', 'Plazo vencido') : left === 1 ? t('Último dia', 'Last day', 'Último día') : t(`Faltam ${left} dias úteis`, `${left} working days left`, `Quedan ${left} días hábiles`);
  const tone = left <= 2 ? 'text-red-700 bg-red-50' : left <= 5 ? 'text-amber-800 bg-amber-50' : 'text-slate-700 bg-slate-100';
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full ${tone}`}>
      {left <= 2 ? <AlertTriangle size={12} aria-hidden /> : <Clock size={12} aria-hidden />} {label}
    </span>
  );
}

const ComplaintsPage: React.FC<{ establishmentId?: number | null; onGoToPlans?: () => void }> = ({ establishmentId, onGoToPlans }) => {
  const { getToken } = useAuth();
  const t = useT();
  const formatDate = makeFormatDate(localeOf(useLang()));
  const SOURCE_LABEL = sourceLabel(t);
  const [conn, setConn] = useState<ConnectionInfo | null>(null);
  const [businessName, setBusinessName] = useState('');
  const [items, setItems] = useState<ComplaintItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<ComplaintItem | null>(null);
  const [paperOpen, setPaperOpen] = useState(false);
  // RJ-13.7: plano Gratuito — sem Livro de Reclamações (as que já existem continuam visíveis).
  const [locked, setLocked] = useState(false);
  const query = establishmentId ? `?establishmentId=${establishmentId}` : '';

  const api = useCallback(async (path: string, init: RequestInit = {}) => {
    const headers = await buildAuthHeaders({ getToken });
    const res = await fetch(path, { ...init, headers: { ...headers, ...(init.body ? { 'Content-Type': 'application/json' } : {}) } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err: any = new Error(data?.message || t('O pedido falhou.', 'The request failed.', 'La solicitud ha fallado.'));
      err.code = data?.code;
      throw err;
    }
    return data;
  }, [getToken, t]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [addrR, list] = await Promise.all([api(`/api/complaints/address${query}`).then((v) => ({ ok: true as const, v }), (e) => ({ ok: false as const, e })), api(`/api/complaints${query}`)]);
      if (!addrR.ok) {
        if ((addrR.e as any)?.code !== 'complaints_plan_required') throw addrR.e;
        setLocked(true); setConn(null);
      } else {
        const addr = addrR.v;
        setLocked(false); setConn(addr);
        if (addr.businessName) setBusinessName(addr.businessName);
      }
      // Os testes e confirmações técnicas não são reclamações: não entram na lista.
      setItems((list.items || []).filter((i: ComplaintItem) => i.source !== 'teste_ligacao' && i.source !== 'confirmacao_reencaminhamento'));
    } catch (error: any) {
      notifyError(error?.message || t('Não foi possível carregar as reclamações.', 'Could not load the complaints.', 'No se pudieron cargar las reclamaciones.'));
    } finally {
      setLoading(false);
    }
  }, [api, query]);

  useEffect(() => { load(); }, [load]);

  const open = async (item: ComplaintItem) => {
    try {
      const full = await api(`/api/complaints/${item.id}`);
      setSelected(full);
      if (full.businessName) setBusinessName(full.businessName);
    } catch (error: any) {
      notifyError(error?.message || t('Não foi possível abrir a reclamação.', 'Could not open the complaint.', 'No se pudo abrir la reclamación.'));
    }
  };

  const onChange = (u: Partial<ComplaintItem> & { id: number }) => {
    setSelected((s) => (s && s.id === u.id ? { ...s, ...u } : s));
    setItems((prev) => prev.map((i) => (i.id === u.id ? { ...i, ...u } : i)));
  };

  const copy = async (text: string, msg: string) => {
    try { await navigator.clipboard.writeText(text); notifySuccess(msg); } catch { notifyError(t('Não foi possível copiar. Selecione o texto e copie à mão.', 'Could not copy. Select the text and copy it manually.', 'No se pudo copiar. Seleccione el texto y cópielo a mano.')); }
  };

  const test = async () => {
    if (!conn) return;
    try {
      const r = await api('/api/complaints/test-connection', { method: 'POST', body: JSON.stringify({ establishmentId: conn.establishmentId }) });
      notifySuccess(t(`Email de teste enviado para ${r.sentTo}. Atualize daqui a uns minutos.`, `Test email sent to ${r.sentTo}. Refresh in a few minutes.`, `Email de prueba enviado a ${r.sentTo}. Actualice en unos minutos.`));
      setConn({ ...conn, testSentAt: r.sentAt, state: 'a_verificar' });
    } catch (error: any) {
      notifyError(error?.message || t('Não foi possível enviar o teste.', 'Could not send the test.', 'No se pudo enviar la prueba.'));
    }
  };

  const openCount = items.filter((i) => i.kind === 'reclamacao' && (i.status === 'nova' || i.status === 'em_resposta')).length;
  const titleOf = (item: ComplaintItem) => {
    const kind = item.kind === 'elogio' ? t('Elogio', 'Compliment', 'Elogio') : item.kind === 'sugestao' ? t('Sugestão', 'Suggestion', 'Sugerencia') : '';
    const base = SOURCE_LABEL[item.source];
    return `${kind ? `${kind} · ` : ''}${base}${item.reference ? ` ${t('n.º', 'no.', 'n.º')} ${item.reference}` : ''}`;
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">{t('Reclamações', 'Complaints', 'Reclamaciones')}</h2>
          <p className="text-sm text-slate-500 mt-1">{t('Livro de Reclamações e Portal da Queixa num só sítio, com o prazo de 15 dias úteis à vista.', 'Livro de Reclamações and Portal da Queixa in one place, with the 15-working-day deadline in sight.', 'Livro de Reclamações y Portal da Queixa en un solo sitio, con el plazo de 15 días hábiles a la vista.')}</p>
        </div>
        <button onClick={load} className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label={t('Atualizar', 'Refresh', 'Actualizar')}>
          <RefreshCw size={18} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>

      {conn && <ComplaintsConnection info={conn} businessName={businessName || t('o seu negócio', 'your business', 'su negocio')} onTest={test} onRefresh={load} onCopy={copy} />}

      {/* RJ-13.7 (maqueta aprovada a 21/12/2026): no plano Gratuito o Livro de Reclamações fica bloqueado. */}
      {locked && (
        <div className="text-center rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8">
          <Lock size={32} className="mx-auto text-brand-600 dark:text-brand-300" aria-hidden />
          <h3 className="text-lg font-bold text-slate-900 dark:text-white mt-3">{t('Livro de Reclamações a partir do Essencial', 'Complaints Book from the Essencial plan', 'Libro de Reclamaciones a partir del Essencial')}</h3>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-2 max-w-md mx-auto">{t('Receba as reclamações do Livro Eletrónico e do Portal da Queixa num só sítio, com a contagem dos 15 dias úteis e avisos de prazo.', 'Get complaints from the Electronic Complaints Book and Portal da Queixa in one place, with the 15-working-day count and deadline alerts.', 'Reciba las reclamaciones del Libro Electrónico y del Portal da Queixa en un solo sitio, con el recuento de 15 días hábiles y avisos de plazo.')}</p>
          {onGoToPlans && (
            <button type="button" onClick={onGoToPlans} className="mt-4 inline-flex px-4 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold">{t('Ver planos', 'See plans', 'Ver planes')}</button>
          )}
        </div>
      )}

      <div className={`grid lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-6 ${locked && items.length === 0 ? 'hidden' : ''}`}>
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm text-slate-500">{t(`${openCount} por responder · ${items.length} no total`, `${openCount} to answer · ${items.length} in total`, `${openCount} por responder · ${items.length} en total`)}</p>
            {conn && (
              <button type="button" onClick={() => setPaperOpen(true)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-brand-600 text-brand-700 dark:text-brand-300 text-xs font-semibold hover:bg-brand-50 dark:hover:bg-brand-900/30">
                <Plus size={13} aria-hidden /> {t('Registar reclamação', 'Record a complaint', 'Registrar reclamación')}
              </button>
            )}
          </div>
          {!loading && !locked && items.length === 0 && (
            <div className="p-6 text-center text-sm text-slate-500 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl">
              {t('Ainda não chegou nenhuma reclamação. Depois de criar a regra no seu email, aparecem aqui sozinhas.', 'No complaints yet. Once the rule is set up in your email, they show up here by themselves.', 'Aún no ha llegado ninguna reclamación. Cuando cree la regla en su email, aparecerán aquí solas.')}
            </div>
          )}
          {items.map((item) => (
            <button
              key={item.id}
              onClick={() => open(item)}
              className={`w-full text-left p-4 rounded-xl border transition ${selected?.id === item.id ? 'border-brand-500 bg-brand-50/40 dark:bg-slate-800' : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300'}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-900 dark:text-white">{titleOf(item)}</span>
                <DeadlineBadge item={item} />
              </div>
              <p className="text-xs text-slate-500 mt-1">{t('Recebida a', 'Received on', 'Recibida el')} {formatDate(item.receivedAt)}{item.dueAt ? ` · ${t('último dia', 'last day', 'último día')} ${formatDate(item.dueAt)}` : ''}</p>
              {item.preview && <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 line-clamp-2">{item.preview}</p>}
            </button>
          ))}
        </div>

        <div>
          {!selected ? (
            <div className="p-8 text-center text-sm text-slate-500 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl">
              {t('Escolha uma reclamação para ver o texto e preparar a resposta.', 'Choose a complaint to see the text and prepare the reply.', 'Elija una reclamación para ver el texto y preparar la respuesta.')}
            </div>
          ) : (
            <ComplaintDetail key={selected.id} item={selected} title={titleOf(selected)} sourceName={SOURCE_LABEL[selected.source]} sourceUrl={SOURCE_URL[selected.source]}
              ownerEmail={conn?.ownerEmail || null} api={api} onChange={onChange} deadlineBadge={<DeadlineBadge item={selected} />} />
          )}
        </div>
      </div>

      {paperOpen && conn && (
        <PaperComplaintDialog establishmentId={conn.establishmentId} api={api} onClose={() => setPaperOpen(false)}
          onSaved={(item) => { setPaperOpen(false); setItems((prev) => [item, ...prev]); void open(item); }} />
      )}
    </div>
  );
};

export default ComplaintsPage;
