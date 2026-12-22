// Separador «Calendário» do módulo Social (maqueta aprovada a 21/12/2026,
// Responder-Ja-maqueta-social-calendario.png): vista do mês com as publicações agendadas.
// Abrir uma publicação mostra o texto, «Copiar texto», «Já publiquei» e «Cancelar agendamento».
// O lembrete sai por email e notificação na manhã do dia (server/services/social-schedule-service.ts).
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Loader2 } from 'lucide-react';
import { useT, useLang, localeOf } from '../utils/i18n';
import { notifyError, notifySuccess } from '../utils/notify';
import DialogPanel from './ui/DialogPanel';
import { recuperarFoco } from '../utils/teclado';
import { PLATFORM_LABEL, lisbonDay, lisbonTime, monthGrid, monthRange, type SchedulePlatform } from '../shared/social-schedule';

export type ScheduledPost = {
  id: number; platform: SchedulePlatform; text: string; imageUrl: string | null; scheduledFor: string;
  status: 'agendado' | 'publicado' | 'cancelado';
};

const CHIP: Record<SchedulePlatform, string> = {
  instagram: 'bg-pink-100 text-pink-900 dark:bg-pink-900/40 dark:text-pink-100',
  // Cores fixas (o tema troca o azul pelo petróleo da marca, e o Facebook e o LinkedIn ficavam iguais).
  facebook: 'bg-[#dbeafe] text-[#1e3a8a] dark:bg-[#1e3a8a]/50 dark:text-[#dbeafe]',
  linkedin: 'bg-[#e0f2fe] text-[#0c4a6e] dark:bg-[#0c4a6e]/50 dark:text-[#e0f2fe]',
  twitter: 'bg-slate-200 text-slate-900 dark:bg-slate-700 dark:text-slate-100',
  tiktok: 'bg-[#ede9fe] text-[#4c1d95] dark:bg-[#4c1d95]/50 dark:text-[#ede9fe]',
};

export default function SocialCalendarPanel({ api, reloadKey = 0, establishmentId = null }: { api: (path: string, init?: RequestInit) => Promise<any>; reloadKey?: number; establishmentId?: number | null }) {
  const t = useT();
  const lang = useLang();
  const hoje = lisbonDay(new Date());
  const [ano, setAno] = useState(() => Number(hoje.slice(0, 4)));
  const [mes, setMes] = useState(() => Number(hoje.slice(5, 7)));
  const [items, setItems] = useState<ScheduledPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [aberto, setAberto] = useState<ScheduledPost | null>(null);
  const [busy, setBusy] = useState<null | 'publicado' | 'cancelado'>(null);

  // Só a resposta do último pedido conta (dois cliques em «Seguinte»: o mês do meio podia chegar depois; revisão do #191).
  const pedido = useRef(0);
  const load = useCallback(async () => {
    const meu = ++pedido.current;
    setLoading(true); setError(null);
    try {
      const { from, to } = monthRange(ano, mes);
      const est = establishmentId !== null ? `&establishmentId=${establishmentId}` : '';
      const data = await api(`/api/social/schedule?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}${est}`);
      if (meu === pedido.current) setItems(data.items || []);
    } catch (e: any) {
      if (meu === pedido.current) setError(e?.message || t('Não foi possível carregar o calendário.', 'Could not load the calendar.', 'No se pudo cargar el calendario.'));
    } finally {
      if (meu === pedido.current) setLoading(false);
    }
  }, [api, ano, mes, t, establishmentId]);
  useEffect(() => { void load(); }, [load, reloadKey]);

  const porDia = useMemo(() => {
    const m = new Map<string, ScheduledPost[]>();
    for (const it of items) {
      const d = lisbonDay(new Date(it.scheduledFor));
      m.set(d, [...(m.get(d) || []), it]);
    }
    return m;
  }, [items]);

  const semanas = monthGrid(ano, mes);
  const locale = localeOf(lang);
  const mesTexto = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(ano, mes - 1, 1)));
  const tituloMes = mesTexto.charAt(0).toUpperCase() + mesTexto.slice(1); // «Janeiro de 2027» (com capitalize ficava «De»)
  const diasSemana = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2024, 0, 1 + i)))); // 1/1/2024 foi segunda
  const nomeDia = (d: string) => new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${d}T12:00:00Z`));

  const mudarMes = (delta: number) => {
    const d = new Date(Date.UTC(ano, mes - 1 + delta, 1));
    setAno(d.getUTCFullYear()); setMes(d.getUTCMonth() + 1);
  };
  const irHoje = () => { setAno(Number(hoje.slice(0, 4))); setMes(Number(hoje.slice(5, 7))); };

  const copiar = async (txt: string) => {
    try { await navigator.clipboard.writeText(txt); notifySuccess(t('Texto copiado.', 'Text copied.', 'Texto copiado.')); }
    catch { notifyError(t('Não foi possível copiar. Selecione o texto e copie à mão.', 'Could not copy. Select the text and copy it manually.', 'No se pudo copiar. Seleccione el texto y cópielo a mano.')); }
  };

  const marcar = async (action: 'publicado' | 'cancelado') => {
    if (!aberto) return;
    setBusy(action);
    try {
      await api(`/api/social/schedule/${aberto.id}`, { method: 'PATCH', body: JSON.stringify({ action }) });
      notifySuccess(action === 'publicado'
        ? t('Marcada como publicada.', 'Marked as posted.', 'Marcada como publicada.')
        : t('Agendamento cancelado.', 'Schedule cancelled.', 'Programación cancelada.'));
      setAberto(null);
      await load();
      // Cancelada, a publicação sai do calendário e levava o foco com ela.
      recuperarFoco('social-calendario-mes');
    } catch (e: any) {
      notifyError(e?.message || t('O pedido falhou.', 'The request failed.', 'La solicitud ha fallado.'));
    } finally {
      setBusy(null);
    }
  };

  const nav = 'px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm hover:bg-slate-50 dark:hover:bg-slate-800';

  return (
    <div className="pt-4">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <h2 id="social-calendario-mes" tabIndex={-1} className="text-xl font-bold outline-none" aria-live="polite">{tituloMes}</h2>
        <div className="flex gap-1.5">
          <button type="button" className={nav} onClick={() => mudarMes(-1)}><span aria-hidden="true">‹</span> {t('Anterior', 'Previous', 'Anterior')}</button>
          <button type="button" className={nav} onClick={irHoje}>{t('Hoje', 'Today', 'Hoy')}</button>
          <button type="button" className={nav} onClick={() => mudarMes(1)}>{t('Seguinte', 'Next', 'Siguiente')} <span aria-hidden="true">›</span></button>
        </div>
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
        {t('Para agendar, use «Agendar» num rascunho em «Criar posts». Recebe um lembrete por email e na app na manhã do dia.', 'To schedule, use “Schedule” on a draft in “Create posts”. You get a reminder by email and in the app on the morning of the day.', 'Para programar, use «Programar» en un borrador de «Crear posts». Recibe un recordatorio por email y en la app la mañana del día.')}
      </p>
      {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300 mb-3">{error}</p>}
      {loading && !items.length ? (
        <p role="status" className="text-sm text-slate-500 flex items-center gap-2"><Loader2 size={16} className="animate-spin" aria-hidden /> {t('A carregar…', 'Loading…', 'Cargando…')}</p>
      ) : (
        /* No telemóvel a tabela desliza para o lado: com foco, também desliza com as setas do teclado. */
        /* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */
        <div className="overflow-x-auto" role="region" tabIndex={0} aria-busy={loading} aria-label={t('Calendário', 'Calendar', 'Calendario')}>
          <table className="w-full min-w-[640px] table-fixed border-collapse rounded-xl overflow-hidden text-xs">
            <caption className="sr-only">{t(`Publicações agendadas em ${tituloMes}`, `Scheduled posts in ${tituloMes}`, `Publicaciones programadas en ${tituloMes}`)}</caption>
            <thead>
              <tr>{diasSemana.map((d) => <th key={d} scope="col" className="bg-slate-50 dark:bg-slate-900 text-slate-500 dark:text-slate-400 font-normal text-left px-2 py-1.5 border border-slate-200 dark:border-slate-800">{d}</th>)}</tr>
            </thead>
            <tbody>
              {semanas.map((sem) => (
                <tr key={sem[0].day}>
                  {sem.map(({ day, inMonth }) => {
                    const doDia = porDia.get(day) || [];
                    const eHoje = day === hoje;
                    return (
                      <td key={day} aria-current={eHoje ? 'date' : undefined}
                        className={`align-top h-24 px-2 py-1.5 border border-slate-200 dark:border-slate-800 ${inMonth ? 'bg-white dark:bg-slate-950' : 'bg-stone-50 dark:bg-slate-900/60'} ${eHoje ? 'outline outline-2 -outline-offset-2 outline-brand-600' : ''}`}>
                        <span className={`${inMonth ? 'text-slate-600 dark:text-slate-300' : 'text-slate-400 dark:text-slate-500'}`}>
                          {Number(day.slice(8, 10))}{eHoje ? ` · ${t('hoje', 'today', 'hoy')}` : ''}
                        </span>
                        {doDia.map((p) => (
                          <button key={p.id} type="button" onClick={() => setAberto(p)}
                            className={`relative block w-full text-left mt-1 rounded-md px-1.5 py-1 leading-snug line-clamp-2 break-words ${CHIP[p.platform]} ${p.status === 'publicado' ? 'line-through opacity-70' : ''}`}>
                            {/* «relative» no botão: sem ele, o texto só para o leitor de ecrã alargava a página no telemóvel (revisão do #195).
                                O nome do botão inclui o texto que se vê (WCAG 2.5.3); o dia e o estado são só para o leitor de ecrã.
                                90 caracteres chegam para as duas linhas à vista e evitam ouvir o post inteiro. */}
                            <span className="sr-only">{nomeDia(day)}, </span>
                            {lisbonTime(new Date(p.scheduledFor))} {PLATFORM_LABEL[p.platform]} · {p.text.length > 90 ? `${p.text.slice(0, 90)}…` : p.text}
                            {p.status === 'publicado' && <span className="sr-only">, {t('publicada', 'posted', 'publicada')}</span>}
                          </button>
                        ))}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {aberto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="presentation">
          <DialogPanel labelledBy="agenda-detalhe-titulo" onClose={() => !busy && setAberto(null)}
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 p-6 shadow-2xl border border-slate-200 dark:border-slate-800">
            <h3 id="agenda-detalhe-titulo" className="text-lg font-bold mb-1">
              {PLATFORM_LABEL[aberto.platform]} · {nomeDia(lisbonDay(new Date(aberto.scheduledFor)))}, {lisbonTime(new Date(aberto.scheduledFor))}
            </h3>
            {aberto.status === 'publicado' && <p className="text-sm text-green-700 dark:text-green-300 mb-2">{t('Já publicada.', 'Already posted.', 'Ya publicada.')}</p>}
            <p className="whitespace-pre-line text-sm text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 rounded-lg p-3 my-3 max-h-64 overflow-y-auto">{aberto.text}</p>
            {aberto.imageUrl && <img src={aberto.imageUrl} alt={t('Imagem da publicação', 'Post image', 'Imagen de la publicación')} className="max-h-40 rounded-lg mb-3" />}
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => setAberto(null)} disabled={!!busy} className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm">{t('Fechar', 'Close', 'Cerrar')}</button>
              {aberto.status === 'agendado' && (
                <>
                  <button type="button" onClick={() => marcar('cancelado')} disabled={!!busy} aria-busy={busy === 'cancelado'}
                    className="px-3.5 py-2 rounded-lg border border-red-300 text-red-700 dark:text-red-300 text-sm">{t('Cancelar agendamento', 'Cancel schedule', 'Cancelar programación')}</button>
                  <button type="button" onClick={() => copiar(aberto.text)} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-brand-600 text-brand-700 dark:text-brand-300 text-sm font-semibold"><Copy size={14} aria-hidden /> {t('Copiar texto', 'Copy text', 'Copiar texto')}</button>
                  <button type="button" onClick={() => marcar('publicado')} disabled={!!busy} aria-busy={busy === 'publicado'}
                    className="px-3.5 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold">{t('Já publiquei', "I've posted it", 'Ya la publiqué')}</button>
                </>
              )}
            </div>
          </DialogPanel>
        </div>
      )}
    </div>
  );
}
