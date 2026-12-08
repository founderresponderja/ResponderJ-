// Reclamações · folha do livro em papel: fotografar, a IA lê, a pessoa confirma (grátis).
// A foto não é guardada: a folha original fica com o negócio (e o original segue para a ASAE).
import React, { useRef, useState } from 'react';
import { Camera, Loader2, X } from 'lucide-react';
import DialogPanel from './ui/DialogPanel';
import { useT } from '../utils/i18n';
import { notifyError, notifySuccess } from '../utils/notify';
import { shrinkPhoto } from '../utils/complaint-print';

type Api = (path: string, init?: RequestInit) => Promise<any>;

const PaperComplaintDialog: React.FC<{ establishmentId: number; api: Api; onSaved: (item: any) => void; onClose: () => void }> = ({ establishmentId, api, onSaved, onClose }) => {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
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

  const save = async () => {
    setBusy('save');
    try {
      const item = await api('/api/complaints/paper', { method: 'POST', body: JSON.stringify({ establishmentId, ...f }) });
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
          <h3 id="dlg-paper" className="text-base font-bold text-slate-900 dark:text-white">{t('Folha de reclamação em papel', 'Paper complaint sheet', 'Hoja de reclamación en papel')}</h3>
          <button type="button" onClick={onClose} aria-label={t('Fechar', 'Close', 'Cerrar')} className="text-slate-500"><X size={18} /></button>
        </div>
        <div className="grid sm:grid-cols-[200px_1fr] gap-5">
          <div>
            <div className="aspect-[3/4] rounded-xl bg-slate-100 dark:bg-slate-800 overflow-hidden grid place-items-center">
              {preview ? <img src={preview} alt={t('Fotografia da folha', 'Photo of the sheet', 'Foto de la hoja')} className="w-full h-full object-cover" /> : <Camera size={28} className="text-slate-400" aria-hidden />}
            </div>
            <button type="button" onClick={() => input.current?.click()} disabled={busy !== null} className="mt-2 w-full inline-flex justify-center items-center gap-1.5 px-3 py-2 rounded-lg border border-brand-600 text-brand-700 text-sm font-semibold disabled:opacity-50">
              {busy === 'read' ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Camera size={14} aria-hidden />}
              {preview ? t('Tirar outra foto', 'Take another photo', 'Hacer otra foto') : t('Fotografar a folha', 'Photograph the sheet', 'Fotografiar la hoja')}
            </button>
            <input ref={input} type="file" accept="image/*" capture="environment" hidden aria-label={t('Fotografia da folha', 'Photo of the sheet', 'Foto de la hoja')}
              onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void read(file); }} />
            <p className="text-xs text-slate-500 mt-1">{t('Grátis. A foto não fica guardada.', 'Free. The photo is not stored.', 'Gratis. La foto no se guarda.')}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500 mb-2">{busy === 'read' ? t('A IA está a ler a folha…', 'The AI is reading the sheet…', 'La IA está leyendo la hoja…') : t('Confirme ou preencha os dados antes de guardar.', 'Check or fill in the details before saving.', 'Confirme o rellene los datos antes de guardar.')}</p>
            <div className="grid sm:grid-cols-[140px_1fr] gap-x-3 gap-y-2 items-center">
              {field('reference', t('N.º da folha', 'Sheet no.', 'N.º de hoja'))}
              {field('complaintDate', t('Data da reclamação', 'Complaint date', 'Fecha de la reclamación'), 'date')}
              {field('consumerName', t('Consumidor', 'Consumer', 'Consumidor'))}
              {field('consumerEmail', t('Email', 'Email', 'Email'), 'email')}
              {field('consumerAddress', t('Morada', 'Postal address', 'Dirección postal'))}
              <label htmlFor="paper-text" className="text-slate-600 text-sm self-start pt-1.5">{t('Texto', 'Text', 'Texto')}</label>
              <textarea id="paper-text" rows={5} className={cls} value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} />
            </div>
            <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 text-xs px-3 py-2">
              <b>{t('Duas obrigações com o mesmo prazo de 15 dias úteis:', 'Two duties with the same 15-working-day deadline:', 'Dos obligaciones con el mismo plazo de 15 días hábiles:')}</b>{' '}
              {t('responder ao consumidor e enviar o original da folha à entidade reguladora (ASAE). A app lembra as duas.', 'reply to the consumer and send the original sheet to the regulator (ASAE). The app reminds you of both.', 'responder al consumidor y enviar el original de la hoja a la entidad reguladora (ASAE). La app le recuerda las dos.')}
            </p>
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
