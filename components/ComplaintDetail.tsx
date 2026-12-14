// Reclamações · detalhe: confirmar os dados do consumidor, responder (email ou carta) e provar o envio.
// Maqueta aprovada a 08/12/2026 (Responder-Ja-Reclamacoes-maqueta.png).
import React, { useEffect, useState } from 'react';
import { AlertTriangle, Archive, CheckCircle2, ExternalLink, FileText, Loader2, Mail, Save } from 'lucide-react';
import { useT, useLang, localeOf } from '../utils/i18n';
import { AiMark as Sparkles } from './Logo';
import { Card, CardContent, CardHeader, CardTitle } from './ui/Card';
import { notifyError, notifySuccess } from '../utils/notify';
import { letterHtml, printHtml, proofHtml } from '../utils/complaint-print';

export type Source = 'livro_reclamacoes' | 'portal_queixa' | 'outro' | 'confirmacao_reencaminhamento' | 'teste_ligacao' | 'livro_papel';
export type Status = 'nova' | 'em_resposta' | 'respondida' | 'arquivada';
export type Kind = 'reclamacao' | 'elogio' | 'sugestao';
export interface ComplaintItem {
  id: number;
  source: Source;
  kind: Kind;
  legalDeadline: boolean;
  originVerified: boolean;
  fromEmail: string | null;
  subject: string | null;
  reference: string | null;
  receivedAt: string;
  dueAt: string | null;
  businessDaysLeft: number | null;
  status: Status;
  responseText: string | null;
  consumerName: string | null;
  consumerEmail: string | null;
  consumerAddress: string | null;
  extracted: boolean;
  replyChannel: 'email' | 'carta' | null;
  replyTo: string | null;
  replySentAt: string | null;
  letterSentAt: string | null;
  platformMarkedAt: string | null;
  regulatorSentAt: string | null;
  preview?: string;
  body?: string;
  businessName?: string;
}

type Api = (path: string, init?: RequestInit) => Promise<any>;
const TRUSTED_SOURCES: Source[] = ['livro_reclamacoes', 'portal_queixa'];

const ComplaintDetail: React.FC<{
  item: ComplaintItem;
  title: string;
  sourceName: string;
  sourceUrl?: string;
  ownerEmail: string | null;
  api: Api;
  onChange: (updated: Partial<ComplaintItem> & { id: number }) => void;
  deadlineBadge: React.ReactNode;
}> = ({ item, title, sourceName, sourceUrl, ownerEmail, api, onChange, deadlineBadge }) => {
  const t = useT();
  const locale = localeOf(useLang());
  const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' }) : '');
  const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Lisbon' }) : '');
  const [draft, setDraft] = useState(item.responseText || '');
  const [fields, setFields] = useState({ consumerName: item.consumerName || '', consumerEmail: item.consumerEmail || '', consumerAddress: item.consumerAddress || '', reference: item.reference || '' });
  const [busy, setBusy] = useState<null | 'draft' | 'save' | 'send' | 'extract'>(null);
  const [delivery, setDelivery] = useState<string | null>(null);
  const [letterDate, setLetterDate] = useState(new Date().toISOString().slice(0, 10));
  const technical = item.source === 'confirmacao_reencaminhamento' || item.source === 'teste_ligacao';
  // Registada à mão (folha em papel ou ficha do livro eletrónico em PDF): não veio por email.
  const manual = !item.fromEmail;
  const isComplaint = item.kind === 'reclamacao';

  // A IA lê os dados do consumidor da notificação na primeira vez que a reclamação é aberta (grátis).
  useEffect(() => {
    if (technical || item.extracted || item.source === 'livro_papel') return;
    let cancelled = false;
    setBusy('extract');
    api(`/api/complaints/${item.id}/extract`, { method: 'POST' })
      .then((u) => {
        if (cancelled) return;
        onChange(u);
        setFields((f) => ({
          consumerName: f.consumerName || u.consumerName || '', consumerEmail: f.consumerEmail || u.consumerEmail || '',
          consumerAddress: f.consumerAddress || u.consumerAddress || '', reference: f.reference || u.reference || '',
        }));
      })
      .catch(() => { /* fica para preencher à mão */ })
      .finally(() => { if (!cancelled) setBusy(null); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id]);

  useEffect(() => {
    if (!item.replySentAt) return;
    api(`/api/complaints/${item.id}/delivery`).then((d) => setDelivery(d.lastEvent || null)).catch(() => {});
  }, [item.id, item.replySentAt, api]);

  const patch = async (body: Record<string, unknown>, ok?: string) => {
    setBusy('save');
    try {
      const u = await api(`/api/complaints/${item.id}`, { method: 'PATCH', body: JSON.stringify(body) });
      onChange(u);
      if (ok) notifySuccess(ok);
      return u;
    } catch (e: any) {
      notifyError(e?.message || t('Não foi possível guardar.', 'Could not save.', 'No se pudo guardar.'));
      return null;
    } finally {
      setBusy(null);
    }
  };

  const saveAll = () => patch({ responseText: draft, ...fields }, t('Guardado.', 'Saved.', 'Guardado.'));

  const generate = async () => {
    setBusy('draft');
    try {
      const data = await api(`/api/complaints/${item.id}/draft`, { method: 'POST' });
      setDraft(data.responseText);
      notifySuccess(t('Rascunho preparado. Reveja-o e ponha o seu nome antes de enviar.', 'Draft ready. Review it and add your name before sending.', 'Borrador listo. Revíselo y ponga su nombre antes de enviar.'));
    } catch (e: any) {
      notifyError(e?.message || t('Não foi possível preparar a resposta.', 'Could not prepare the reply.', 'No se pudo preparar la respuesta.'));
    } finally {
      setBusy(null);
    }
  };

  const send = async () => {
    setBusy('send');
    try {
      await api(`/api/complaints/${item.id}`, { method: 'PATCH', body: JSON.stringify(fields) });
      const u = await api(`/api/complaints/${item.id}/send`, { method: 'POST', body: JSON.stringify({ to: fields.consumerEmail, text: draft }) });
      onChange(u);
      notifySuccess(t('Resposta enviada.', 'Reply sent.', 'Respuesta enviada.'));
    } catch (e: any) {
      notifyError(e?.message || t('Não foi possível enviar.', 'Could not send.', 'No se pudo enviar.'));
    } finally {
      setBusy(null);
    }
  };

  const printLetter = async () => {
    // Só imprime o que ficou guardado (Graphify, PR #125): se guardar falhar, a pessoa vê o erro e tenta de novo.
    const saved = await patch({ responseText: draft, ...fields });
    if (!saved) return;
    const ok = printHtml(letterHtml({ businessName: item.businessName || '', consumerName: fields.consumerName, consumerAddress: fields.consumerAddress, reference: fields.reference || null, text: draft, date: new Date(), locale }));
    if (!ok) notifyError(t('O browser bloqueou a janela. Permita janelas para este site e tente outra vez.', 'The browser blocked the window. Allow pop-ups for this site and try again.', 'El navegador bloqueó la ventana. Permita ventanas emergentes para este sitio e inténtelo de nuevo.'));
  };

  const printProof = () => {
    printHtml(proofHtml({
      businessName: item.businessName || '', reference: item.reference, receivedAt: item.receivedAt, dueAt: item.dueAt,
      sentTo: item.replyTo || '', copyTo: ownerEmail, sentAt: item.replySentAt!, emailId: null,
      delivery: delivery === 'delivered' ? 'entregue ao servidor de email do destinatário' : delivery === 'bounced' ? 'devolvido (não entregue)' : delivery,
      text: item.responseText || draft, locale,
    }));
  };

  const fieldCls = 'w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm';
  const emailOk = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(fields.consumerEmail.trim());
  const placeholderLeft = /\[nome do responsável\]/i.test(draft);
  const answered = item.status === 'respondida';

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base">{title}</CardTitle>
          {deadlineBadge}
        </div>
        <p className="text-xs text-slate-500">
          {item.source === 'livro_papel' ? t('Folha em papel', 'Paper sheet', 'Hoja en papel') : manual ? t('Ficha do livro eletrónico (PDF), registada à mão', 'Electronic book sheet (PDF), recorded by hand', 'Hoja del libro electrónico (PDF), registrada a mano') : item.fromEmail} · {t('recebida a', 'received on', 'recibida el')} {day(item.receivedAt)}
          {item.dueAt ? ` · ${t('último dia', 'last day', 'último día')} ${day(item.dueAt)}${item.legalDeadline ? t(' (prazo legal de 15 dias úteis)', ' (15-working-day legal deadline)', ' (plazo legal de 15 días hábiles)') : t(' (prazo recomendado)', ' (recommended deadline)', ' (plazo recomendado)')}` : ''}
        </p>
        {!technical && !manual && TRUSTED_SOURCES.includes(item.source) && (
          item.originVerified
            ? <span className="inline-flex w-fit items-center gap-1 text-xs font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-full mt-1"><CheckCircle2 size={12} aria-hidden /> {t(`Veio da plataforma ${sourceName}`, `Came from the ${sourceName} platform`, `Vino de la plataforma ${sourceName}`)}</span>
            : <p className="text-xs rounded-lg border border-amber-200 bg-amber-50 text-amber-800 px-2.5 py-1.5 mt-1"><AlertTriangle size={12} className="inline mr-1" aria-hidden />{t('Não foi possível confirmar que este email veio da plataforma. Confirme que é verdadeiro antes de responder.', 'We could not confirm this email came from the platform. Check it is genuine before replying.', 'No se pudo confirmar que este email vino de la plataforma. Confirme que es auténtico antes de responder.')}</p>
        )}
        {!technical && item.source === 'outro' && (
          <p className="text-xs rounded-lg border border-amber-200 bg-amber-50 text-amber-800 px-2.5 py-1.5 mt-1"><AlertTriangle size={12} className="inline mr-1" aria-hidden />{t('Este email não veio da plataforma do Livro de Reclamações nem do Portal da Queixa. Confirme que é verdadeiro antes de responder.', 'This email did not come from the Livro de Reclamações or Portal da Queixa platform. Check it is genuine before replying.', 'Este email no vino de la plataforma del Livro de Reclamações ni del Portal da Queixa. Confirme que es auténtico antes de responder.')}</p>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="max-h-64 overflow-y-auto whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 rounded-lg p-3">{item.body}</div>

        {!technical && (
          <>
            <fieldset>
              <legend className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                {manual ? t('Dados do consumidor', 'Consumer details', 'Datos del consumidor') : t('Confirme os dados que a IA leu da notificação', 'Check the details the AI read from the notice', 'Confirme los datos que la IA leyó del aviso')}
                {busy === 'extract' && <span className="ml-2 font-normal text-slate-500"><Loader2 size={12} className="inline animate-spin mr-1" aria-hidden />{t('a ler…', 'reading…', 'leyendo…')}</span>}
              </legend>
              <div className="grid sm:grid-cols-[140px_1fr] gap-x-3 gap-y-2 items-center text-sm">
                <label htmlFor="c-name" className="text-slate-600 dark:text-slate-300">{t('Consumidor', 'Consumer', 'Consumidor')}</label>
                <input id="c-name" className={fieldCls} value={fields.consumerName} onChange={(e) => setFields({ ...fields, consumerName: e.target.value })} />
                <label htmlFor="c-email" className="text-slate-600 dark:text-slate-300">{t('Responder por email', 'Reply by email', 'Responder por email')}</label>
                <input id="c-email" type="email" className={fieldCls} value={fields.consumerEmail} onChange={(e) => setFields({ ...fields, consumerEmail: e.target.value })} placeholder={t('(não indicado)', '(not given)', '(no indicado)')} />
                <label htmlFor="c-addr" className="text-slate-600 dark:text-slate-300">{t('Morada', 'Postal address', 'Dirección postal')}</label>
                <input id="c-addr" className={fieldCls} value={fields.consumerAddress} onChange={(e) => setFields({ ...fields, consumerAddress: e.target.value })} placeholder={t('(não indicada)', '(not given)', '(no indicada)')} />
                <label htmlFor="c-ref" className="text-slate-600 dark:text-slate-300">{t('N.º da reclamação', 'Complaint no.', 'N.º de reclamación')}</label>
                <input id="c-ref" className={fieldCls} value={fields.reference} onChange={(e) => setFields({ ...fields, reference: e.target.value })} />
              </div>
            </fieldset>

            {!answered && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="complaint-reply" className="text-sm font-medium text-slate-700 dark:text-slate-300">{t('A sua resposta', 'Your reply', 'Su respuesta')}</label>
                  <button type="button" onClick={generate} disabled={busy !== null} className="inline-flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg border border-brand-600 text-brand-700 dark:text-brand-300 hover:bg-brand-50 dark:hover:bg-brand-900/30 disabled:opacity-60">
                    {busy === 'draft' ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Sparkles size={14} />} {t('Preparar com IA (1 crédito)', 'Draft with AI (1 credit)', 'Preparar con IA (1 crédito)')}
                  </button>
                </div>
                <textarea id="complaint-reply" value={draft} onChange={(e) => setDraft(e.target.value)} rows={10}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-sm"
                  placeholder={t('Escreva aqui a resposta, ou peça um rascunho à IA.', 'Write the reply here, or ask the AI for a draft.', 'Escriba aquí la respuesta, o pida un borrador a la IA.')} />
                {placeholderLeft && <p className="text-xs text-amber-800">{t('Substitua [nome do responsável] pelo seu nome antes de enviar.', 'Replace [nome do responsável] with your name before sending.', 'Sustituya [nome do responsável] por su nombre antes de enviar.')}</p>}
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={send} disabled={busy !== null || !emailOk || draft.trim().length < 20 || placeholderLeft}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-sm rounded-lg bg-brand-600 text-white font-semibold hover:bg-brand-700 disabled:bg-slate-200 disabled:text-slate-400">
                    {busy === 'send' ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Mail size={14} aria-hidden />}
                    {emailOk ? t(`Enviar resposta para ${fields.consumerEmail.trim()}`, `Send reply to ${fields.consumerEmail.trim()}`, `Enviar respuesta a ${fields.consumerEmail.trim()}`) : t('Enviar resposta', 'Send reply', 'Enviar respuesta')}
                  </button>
                  <button type="button" onClick={printLetter} disabled={busy !== null || draft.trim().length < 20 || !fields.consumerAddress.trim()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-50">
                    <FileText size={14} aria-hidden /> {t('Gerar carta (PDF)', 'Create letter (PDF)', 'Generar carta (PDF)')}
                  </button>
                  <button type="button" onClick={saveAll} disabled={busy !== null} className="inline-flex items-center gap-1.5 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700">
                    <Save size={14} aria-hidden /> {t('Guardar rascunho', 'Save draft', 'Guardar borrador')}
                  </button>
                  <button type="button" onClick={() => patch({ status: 'arquivada' }, t('Arquivada.', 'Archived.', 'Archivada.'))} disabled={busy !== null || item.status === 'arquivada'}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-sm rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800">
                    <Archive size={14} aria-hidden /> {t('Arquivar', 'Archive', 'Archivar')}
                  </button>
                </div>
                <p className="text-xs text-slate-500">
                  {t(`Sai em nome de ${item.businessName || 'o seu negócio'}; se o consumidor responder, a resposta vai para ${ownerEmail || 'o seu email'}. Recebe uma cópia. Se o consumidor só deu morada, use «Gerar carta (PDF)», imprima, assine e envie pelo correio.`,
                    `It is sent on behalf of ${item.businessName || 'your business'}; if the consumer replies, it goes to ${ownerEmail || 'your email'}. You get a copy. If the consumer only gave a postal address, use «Create letter (PDF)», print, sign and post it.`,
                    `Sale en nombre de ${item.businessName || 'su negocio'}; si el consumidor responde, la respuesta va a ${ownerEmail || 'su email'}. Recibe una copia. Si el consumidor solo dio dirección postal, use «Generar carta (PDF)», imprima, firme y envíela por correo.`)}
                </p>
                {fields.consumerAddress.trim() && (
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <label htmlFor="c-letter" className="text-slate-600 dark:text-slate-300">{t('Carta enviada pelo correio a', 'Letter posted on', 'Carta enviada por correo el')}</label>
                    <input id="c-letter" type="date" className={`${fieldCls} w-auto`} value={letterDate} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setLetterDate(e.target.value)} />
                    <button type="button" disabled={busy !== null} onClick={() => patch({ responseText: draft, ...fields, letterSentAt: letterDate }, t('Registado como respondida por carta.', 'Recorded as answered by letter.', 'Registrada como respondida por carta.'))}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold">{t('Registar envio da carta', 'Record letter sent', 'Registrar envío de la carta')}</button>
                  </div>
                )}
              </>
            )}

            {answered && (
              <div className="space-y-3">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-900/20 dark:text-emerald-200 px-3 py-2 text-sm">
                  <CheckCircle2 size={14} className="inline mr-1" aria-hidden />
                  {item.replyChannel === 'carta'
                    ? t(`Respondida por carta, enviada a ${day(item.letterSentAt)}.`, `Answered by letter, posted on ${day(item.letterSentAt)}.`, `Respondida por carta, enviada el ${day(item.letterSentAt)}.`)
                    : item.replySentAt
                      ? t(`Resposta enviada a ${when(item.replySentAt)} para ${item.replyTo}.`, `Reply sent on ${when(item.replySentAt)} to ${item.replyTo}.`, `Respuesta enviada el ${when(item.replySentAt)} a ${item.replyTo}.`)
                      : t('Marcada como respondida.', 'Marked as answered.', 'Marcada como respondida.')}
                </div>
                {delivery === 'bounced' && (
                  <p role="alert" className="rounded-xl border border-red-200 bg-red-50 text-red-700 px-3 py-2 text-sm">
                    {t(`O email não foi entregue a ${item.replyTo}. Responda por carta; o prazo continua a contar.`, `The email was not delivered to ${item.replyTo}. Reply by letter; the deadline keeps running.`, `El email no se entregó a ${item.replyTo}. Responda por carta; el plazo sigue corriendo.`)}
                  </p>
                )}
                {item.replySentAt && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 dark:bg-slate-800/60 px-3 py-2 text-xs leading-relaxed">
                    <b>{t('Prova de envio', 'Proof of sending', 'Prueba de envío')}</b><br />
                    {t('Para', 'To', 'Para')}: {item.replyTo}{ownerEmail ? ` · ${t('Cópia', 'Copy', 'Copia')}: ${ownerEmail}` : ''}<br />
                    {t('Data e hora', 'Date and time', 'Fecha y hora')}: {when(item.replySentAt)} ({t('hora de Lisboa', 'Lisbon time', 'hora de Lisboa')})<br />
                    {t('Entrega', 'Delivery', 'Entrega')}: {delivery === 'delivered' ? t('entregue ao servidor de email do destinatário', 'delivered to the recipient\'s mail server', 'entregado al servidor de correo del destinatario') : delivery || t('enviado', 'sent', 'enviado')}<br />
                    <button type="button" onClick={printProof} className="underline text-brand-700 dark:text-brand-300 mt-1">{t('Descarregar a resposta e a prova (PDF)', 'Download the reply and proof (PDF)', 'Descargar la respuesta y la prueba (PDF)')}</button>
                  </div>
                )}
                {isComplaint && item.source !== 'livro_papel' && sourceUrl && !item.platformMarkedAt && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-200 px-3 py-2 text-sm">
                    <b>{t('Falta 1 passo: marcar como tratada na plataforma.', '1 step left: mark it as handled on the platform.', 'Falta 1 paso: marcarla como tratada en la plataforma.')}</b>{' '}
                    {t('Abra a reclamação na plataforma, escolha «Tratar» e mude o estado; pode anexar o PDF da resposta.', 'Open the complaint on the platform, choose «Tratar» and change the status; you can attach the reply PDF.', 'Abra la reclamación en la plataforma, elija «Tratar» y cambie el estado; puede adjuntar el PDF de la respuesta.')}
                    <div className="flex gap-2 mt-2">
                      <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-brand-600 text-brand-700 dark:text-brand-300 text-xs font-semibold"><ExternalLink size={12} aria-hidden /> {t('Abrir a plataforma', 'Open the platform', 'Abrir la plataforma')}</a>
                      <button type="button" onClick={() => patch({ platformMarked: true }, t('Registado.', 'Recorded.', 'Registrado.'))} className="px-3 py-1.5 rounded-lg bg-brand-600 text-white text-xs font-semibold">{t('Já marquei como tratada', 'I have marked it as handled', 'Ya la marqué como tratada')}</button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {item.source === 'livro_papel' && !item.regulatorSentAt && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 text-amber-800 px-3 py-2 text-sm">
                {t(`Também tem de enviar o original da folha à entidade reguladora (ASAE) até ${day(item.dueAt)}.`, `You also have to send the original sheet to the regulator (ASAE) by ${day(item.dueAt)}.`, `También tiene que enviar el original de la hoja a la entidad reguladora (ASAE) antes del ${day(item.dueAt)}.`)}
                <button type="button" onClick={() => patch({ regulatorSent: true }, t('Registado.', 'Recorded.', 'Registrado.'))} className="ml-2 px-3 py-1 rounded-lg border border-amber-300 text-xs font-semibold">{t('Já enviei', 'Sent', 'Ya la envié')}</button>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
};

export default ComplaintDetail;
