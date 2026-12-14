// Reclamações · registar à mão (maqueta aprovada a 14/12/2026):
// - folha do livro em papel: fotografar, a IA lê, a pessoa confirma (grátis). A foto não é guardada:
//   a folha original fica com o negócio (e o original segue para a ASAE);
// - ficha do Livro de Reclamações Eletrónico (PDF): lida no servidor, sem IA. O PDF não é guardado e
//   não há original para enviar: a entidade reguladora já recebe a reclamação pela plataforma.
import React, { useRef, useState } from 'react';
import { Camera, FileText, Loader2, X } from 'lucide-react';
import DialogPanel from './ui/DialogPanel';
import { useT } from '../utils/i18n';
import { notifyError, notifySuccess } from '../utils/notify';
import { shrinkPhoto } from '../utils/complaint-print';

type Api = (path: string, init?: RequestInit) => Promise<any>;
type Mode = 'foto' | 'pdf';

/** Limite do PDF: o pedido ao servidor vai em base64 e tem de caber em 4 MB. */
export const MAX_LRE_PDF_BYTES = 2_800_000;

const fileToBase64 = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '');
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(file);
});

const PaperComplaintDialog: React.FC<{ establishmentId: number; api: Api; onSaved: (item: any) => void; onClose: () => void }> = ({ establishmentId, api, onSaved, onClose }) => {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const pdfInput = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<Mode>('foto');
  const [preview, setPreview] = useState<string | null>(null);
  const [pdfName, setPdfName] = useState<string | null>(null);
  const [busy, setBusy] = useState<null | 'read' | 'save'>(null);
  const [f, setF] = useState({ reference: '', complaintDate: '', consumerName: '', consumerEmail: '', consumerAddress: '', text: '' });

  const read = async (file: File) => {
    setPreview(URL.createObjectURL(file));
    setBusy('read');
    try {
      const photo = await shrinkPhoto(file);
      const data = await api('/api/complaints/paper/read', { method: 'POST', body: JSON.stringify({ establishmentId, image: photo.data, mimeType: photo.mimeType }) });
      setF({
        reference: data.reference || '', complaintDate: data.complaintDate || '', consumerName: data.consumerName || '',
        consumerEmail: data.consumerEmail || '', consumerAddress: data.consumerAddress || '', text: data.text || '',
      });
    } catch (e: any) {
      notifyError(e?.message || t('Não foi possível ler a fotografia. Preencha à mão.', 'Could not read the photo. Fill it in by hand.', 'No se pudo leer la foto. Rellénela a mano.'));
    } finally {
      setBusy(null);
    }
  };

  const readPdf = async (file: File) => {
    if (file.size > MAX_LRE_PDF_BYTES) {
      notifyError(t('O PDF tem mais de 2,8 MB. Preencha à mão.', 'The PDF is larger than 2.8 MB. Fill it in by hand.', 'El PDF supera los 2,8 MB. Rellénelo a mano.'));
      return;
    }
    setPdfName(file.name);
    setBusy('read');
    try {
      const pdf = await fileToBase64(file);
      const data = await api('/api/complaints/paper/pdf', { method: 'POST', body: JSON.stringify({ establishmentId, pdf }) });
      setF({
        reference: data.reference || '', complaintDate: data.complaintDate || '', consumerName: data.consumerName || '',
        consumerEmail: data.consumerEmail || '', consumerAddress: data.consumerAddress || '', text: data.text || '',
      });
      if (!data.isLre) notifyError(t('Este PDF não parece uma ficha do Livro de Reclamações Eletrónico. Confirme os dados.', 'This PDF does not look like an electronic complaint book sheet. Check the details.', 'Este PDF no parece una hoja del Libro de Reclamaciones electrónico. Confirme los datos.'));
    } catch (e: any) {
      // Não deixar os dados de outro PDF com o nome deste (revisão do PR #150).
      setF({ reference: '', complaintDate: '', consumerName: '', consumerEmail: '', consumerAddress: '', text: '' });
      notifyError(e?.message || t('Não foi possível ler o PDF. Preencha à mão.', 'Could not read the PDF. Fill it in by hand.', 'No se pudo leer el PDF. Rellénelo a mano.'));
    } finally {
      setBusy(null);
    }
  };

  const switchMode = (next: Mode) => {
    if (next === mode || busy) return;
    setMode(next);
    setPreview(null);
    setPdfName(null);
    setF({ reference: '', complaintDate: '', consumerName: '', consumerEmail: '', consumerAddress: '', text: '' });
  };

  const save = async () => {
    setBusy('save');
    try {
      const item = await api('/api/complaints/paper', { method: 'POST', body: JSON.stringify({ establishmentId, ...f, electronic: mode === 'pdf' }) });
      notifySuccess(t('Reclamação guardada. O prazo de 15 dias úteis já está a contar.', 'Complaint saved. The 15-working-day deadline is running.', 'Reclamación guardada. El plazo de 15 días hábiles ya corre.'));
      onSaved(item);
    } catch (e: any) {
      notifyError(e?.message || t('Não foi possível guardar.', 'Could not save.', 'No se pudo guardar.'));
    } finally {
      setBusy(null);
    }
  };

  const cls = 'w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm';
  const field = (key: keyof typeof f, label: string, type = 'text') => (
    <>
      <label htmlFor={`paper-${String(key)}`} className="text-slate-600 text-sm">{label}</label>
      <input id={`paper-${String(key)}`} type={type} className={cls} value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })} />
    </>
  );

  return (
    <div role="presentation" className="fixed inset-0 z-50 bg-black/50 grid place-items-center p-4" onClick={onClose}>
      <DialogPanel onClose={onClose} labelledBy="dlg-paper" onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 p-5 shadow-xl">
        <div className="flex items-center justify-between mb-3">
          <h3 id="dlg-paper" className="text-base font-bold text-slate-900 dark:text-white">{t('Registar reclamação', 'Record a complaint', 'Registrar reclamación')}</h3>
          <button type="button" onClick={onClose} aria-label={t('Fechar', 'Close', 'Cerrar')} className="text-slate-500"><X size={18} /></button>
        </div>
        <div className="flex flex-col sm:inline-flex sm:flex-row rounded-xl border border-slate-300 dark:border-slate-700 overflow-hidden mb-4" role="group" aria-label={t('Tipo de livro', 'Type of complaint book', 'Tipo de libro')}>
          <button type="button" aria-pressed={mode === 'foto'} onClick={() => switchMode('foto')} disabled={busy !== null}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-semibold ${mode === 'foto' ? 'bg-brand-600 text-white' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'}`}>
            <Camera size={14} aria-hidden /> {t('Folha em papel (foto)', 'Paper sheet (photo)', 'Hoja en papel (foto)')}
          </button>
          <button type="button" aria-pressed={mode === 'pdf'} onClick={() => switchMode('pdf')} disabled={busy !== null}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-semibold ${mode === 'pdf' ? 'bg-brand-600 text-white' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'}`}>
            <FileText size={14} aria-hidden /> {t('Livro eletrónico (PDF)', 'Electronic book (PDF)', 'Libro electrónico (PDF)')}
          </button>
        </div>
        <div className="grid sm:grid-cols-[200px_1fr] gap-5">
          {mode === 'pdf' ? (
          <div>
            <div className="aspect-[3/4] rounded-xl bg-orange-50 border border-orange-200 text-orange-800 dark:bg-slate-800 dark:border-slate-700 dark:text-orange-300 overflow-hidden grid place-items-center p-3 text-center text-sm">
              {pdfName ? <span className="break-all"><FileText size={28} className="mx-auto mb-2" aria-hidden /><b>{pdfName}</b></span> : <FileText size={28} className="text-orange-700" aria-hidden />}
            </div>
            <button type="button" onClick={() => pdfInput.current?.click()} disabled={busy !== null} className="mt-2 w-full inline-flex justify-center items-center gap-1.5 px-3 py-2 rounded-lg border border-brand-600 text-brand-700 dark:text-brand-300 text-sm font-semibold disabled:opacity-50">
              {busy === 'read' ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <FileText size={14} aria-hidden />}
              {pdfName ? t('Escolher outro PDF', 'Choose another PDF', 'Elegir otro PDF') : t('Escolher o PDF da ficha', 'Choose the sheet PDF', 'Elegir el PDF de la hoja')}
            </button>
            <input ref={pdfInput} type="file" accept="application/pdf,.pdf" hidden aria-label={t('PDF da ficha', 'Sheet PDF', 'PDF de la hoja')}
              onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void readPdf(file); }} />
            <p className="text-xs text-slate-500 mt-1">{t('Grátis e sem IA. O PDF não fica guardado, nem o n.º do Cartão de Cidadão.', 'Free and without AI. Neither the PDF nor the ID card number is stored.', 'Gratis y sin IA. No se guarda el PDF ni el n.º del documento de identidad.')}</p>
          </div>
          ) : (
          <div>
            <div className="aspect-[3/4] rounded-xl bg-slate-100 dark:bg-slate-800 overflow-hidden grid place-items-center">
              {preview ? <img src={preview} alt={t('Fotografia da folha', 'Photo of the sheet', 'Foto de la hoja')} className="w-full h-full object-cover" /> : <Camera size={28} className="text-slate-500" aria-hidden />}
            </div>
            <button type="button" onClick={() => input.current?.click()} disabled={busy !== null} className="mt-2 w-full inline-flex justify-center items-center gap-1.5 px-3 py-2 rounded-lg border border-brand-600 text-brand-700 dark:text-brand-300 text-sm font-semibold disabled:opacity-50">
              {busy === 'read' ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Camera size={14} aria-hidden />}
              {preview ? t('Tirar outra foto', 'Take another photo', 'Hacer otra foto') : t('Fotografar a folha', 'Photograph the sheet', 'Fotografiar la hoja')}
            </button>
            <input ref={input} type="file" accept="image/*" capture="environment" hidden aria-label={t('Fotografia da folha', 'Photo of the sheet', 'Foto de la hoja')}
              onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void read(file); }} />
            <p className="text-xs text-slate-500 mt-1">{t('Grátis. A foto não fica guardada.', 'Free. The photo is not stored.', 'Gratis. La foto no se guarda.')}</p>
          </div>
          )}
          <div>
            <p className="text-xs text-slate-500 mb-2">{busy === 'read' ? (mode === 'pdf' ? t('A ler o PDF…', 'Reading the PDF…', 'Leyendo el PDF…') : t('A IA está a ler a folha…', 'The AI is reading the sheet…', 'La IA está leyendo la hoja…')) : t('Confirme ou preencha os dados antes de guardar.', 'Check or fill in the details before saving.', 'Confirme o rellene los datos antes de guardar.')}</p>
            <div className="grid sm:grid-cols-[140px_1fr] gap-x-3 gap-y-2 items-center">
              {mode === 'pdf'
                ? field('reference', t('N.º da reclamação', 'Complaint no.', 'N.º de reclamación'))
                : field('reference', t('N.º da folha', 'Sheet no.', 'N.º de hoja'))}
              {field('complaintDate', t('Data da reclamação', 'Complaint date', 'Fecha de la reclamación'), 'date')}
              {field('consumerName', t('Consumidor', 'Consumer', 'Consumidor'))}
              {field('consumerEmail', t('Email', 'Email', 'Email'), 'email')}
              {field('consumerAddress', t('Morada', 'Postal address', 'Dirección postal'))}
              <label htmlFor="paper-text" className="text-slate-600 text-sm self-start pt-1.5">{t('Texto', 'Text', 'Texto')}</label>
              <textarea id="paper-text" rows={5} className={cls} value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} />
            </div>
            {mode === 'pdf' ? (
            <p className="mt-3 rounded-xl border border-sky-200 bg-sky-50 text-sky-800 text-xs px-3 py-2">
              <b>{t('Prazo: 15 dias úteis a contar da data da reclamação.', 'Deadline: 15 working days from the complaint date.', 'Plazo: 15 días hábiles desde la fecha de la reclamación.')}</b>{' '}
              {t('No livro eletrónico não há original para enviar: a entidade reguladora já recebe a reclamação pela plataforma.', 'With the electronic book there is no original to send: the regulator already receives the complaint through the platform.', 'En el libro electrónico no hay original que enviar: la entidad reguladora ya recibe la reclamación por la plataforma.')}
            </p>
            ) : (
            <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 text-xs px-3 py-2">
              <b>{t('Duas obrigações com o mesmo prazo de 15 dias úteis:', 'Two duties with the same 15-working-day deadline:', 'Dos obligaciones con el mismo plazo de 15 días hábiles:')}</b>{' '}
              {t('responder ao consumidor e enviar o original da folha à entidade reguladora (ASAE). A app lembra as duas.', 'reply to the consumer and send the original sheet to the regulator (ASAE). The app reminds you of both.', 'responder al consumidor y enviar el original de la hoja a la entidad reguladora (ASAE). La app le recuerda las dos.')}
            </p>
            )}
            <div className="flex gap-2 mt-3">
              <button type="button" onClick={save} disabled={busy !== null || f.text.trim().length < 3 || !f.complaintDate}
                className="px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold disabled:bg-slate-200 disabled:text-slate-400">
                {busy === 'save' ? <Loader2 size={14} className="inline animate-spin mr-1" aria-hidden /> : null}{t('Guardar reclamação', 'Save complaint', 'Guardar reclamación')}
              </button>
              <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm">{t('Cancelar', 'Cancel', 'Cancelar')}</button>
            </div>
          </div>
        </div>
      </DialogPanel>
    </div>
  );
};

export default PaperComplaintDialog;
