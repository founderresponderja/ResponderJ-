import React, { useState } from 'react';
import DialogPanel from './ui/DialogPanel';
import { useT, useLang } from '../utils/i18n';
import { Building2, Plus, Pencil, Trash2, X, Loader2, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { BUSINESS_TYPES, BRAND_TONES, optionText, type BusinessOption } from '../shared/business-options';

// RJ-5.8: a agência adiciona, edita, remove e escolhe os negócios (clientes) com que trabalha.

export type AgencyClientItem = {
  id: number;
  name: string;
  type?: string | null;
  brandTone?: string | null;
  responseGuidelines?: string | null;
  connectedPlatforms?: string[];
};

type Props = {
  clients: AgencyClientItem[];
  selectedId: number | null;
  canManage: boolean;
  limit: number;
  onSelect: (id: number) => void;
  onChanged: (selectId?: number | null) => void | Promise<void>;
};

type FormState = { name: string; type: string; brandTone: string; responseGuidelines: string };
const EMPTY: FormState = { name: '', type: '', brandTone: 'professional', responseGuidelines: '' };

const labelOf = (list: BusinessOption[], v: string | null | undefined, lang: string) => {
  const o = list.find((x) => x.value === v);
  return o ? optionText(o, lang) : undefined;
};

const inputClass = 'w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 p-2.5 text-sm focus:ring-2 focus:ring-brand-500 outline-none';

const AgencyClientsManager = ({ clients, selectedId, canManage, limit, onSelect, onChanged }: Props) => {
  const t = useT();
  const lang = useLang();
  const [editing, setEditing] = useState<AgencyClientItem | 'new' | null>(null);
  const [removing, setRemoving] = useState<AgencyClientItem | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const atLimit = limit !== -1 && clients.length >= limit;

  const openNew = () => { setForm(EMPTY); setError(null); setEditing('new'); };
  const openEdit = (c: AgencyClientItem) => {
    setForm({ name: c.name, type: c.type || '', brandTone: c.brandTone || 'professional', responseGuidelines: c.responseGuidelines || '' });
    setError(null);
    setEditing(c);
  };

  const send = async (method: string, url: string, body?: unknown) => {
    const res = await fetch(url, {
      method,
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json?.message || t('Não foi possível guardar. Tente outra vez.', 'Could not save. Please try again.', 'No se pudo guardar. Inténtelo de nuevo.'));
    return json;
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) { setError(t('O nome do negócio é obrigatório.', 'The business name is required.', 'El nombre del negocio es obligatorio.')); return; }
    setBusy(true); setError(null);
    try {
      const body = { name: form.name, type: form.type || null, brandTone: form.brandTone, responseGuidelines: form.responseGuidelines };
      if (editing === 'new') {
        const created = await send('POST', '/api/agency/clients', body);
        await onChanged(created?.id ?? null);
      } else if (editing) {
        await send('PATCH', `/api/agency/clients/${editing.id}`, body);
        await onChanged();
      }
      setEditing(null);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!removing) return;
    setBusy(true); setError(null);
    try {
      await send('DELETE', `/api/agency/clients/${removing.id}`);
      const next = clients.find((c) => c.id !== removing.id);
      await onChanged(removing.id === selectedId ? next?.id ?? null : undefined);
      setRemoving(null);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
        <div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">{t('Negócios', 'Businesses', 'Negocios')}</h3>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {limit === -1 ? t(`${clients.length} negócios`, `${clients.length} businesses`, `${clients.length} negocios`) : t(`${clients.length} de ${limit} negócios do plano`, `${clients.length} of ${limit} businesses in the plan`, `${clients.length} de ${limit} negocios del plan`)}. {t('A Caixa de entrada, as plataformas e as respostas seguem o negócio escolhido.', 'The Inbox, platforms and replies follow the chosen business.', 'La Bandeja de entrada, las plataformas y las respuestas siguen el negocio elegido.')}
          </p>
        </div>
        {canManage && (
          <button
            onClick={openNew}
            disabled={atLimit}
            title={atLimit ? t(`Limite de ${limit} negócios atingido`, `Limit of ${limit} businesses reached`, `Límite de ${limit} negocios alcanzado`) : undefined}
            className="self-start flex items-center gap-2 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white rounded-lg text-sm font-medium transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Plus size={16} /> {t('Adicionar negócio', 'Add business', 'Añadir negocio')}
          </button>
        )}
      </div>
      {atLimit && canManage && (
        <p className="text-xs text-amber-700 dark:text-amber-400 mb-3">{t(`Atingiu o limite de ${limit} negócios do plano. Para adicionar outro, remova um que já não use.`, `You have reached the plan limit of ${limit} businesses. To add another, remove one you no longer use.`, `Ha alcanzado el límite de ${limit} negocios del plan. Para añadir otro, elimine uno que ya no use.`)}</p>
      )}

      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {clients.map((c) => {
          const active = c.id === selectedId;
          return (
            <li key={c.id} className="py-3 flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${active ? 'bg-brand-100 dark:bg-brand-900/40' : 'bg-slate-100 dark:bg-slate-800'}`}>
                  <Building2 size={16} className={active ? 'text-brand-600' : 'text-slate-500'} />
                </div>
                <div className="min-w-0">
                  <p className="font-medium text-slate-900 dark:text-white truncate">{c.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {[labelOf(BUSINESS_TYPES, c.type, lang), labelOf(BRAND_TONES, c.brandTone, lang), (c.connectedPlatforms || []).join(', ') || t('Sem plataformas ligadas', 'No platforms connected', 'Sin plataformas conectadas')].filter(Boolean).join(' · ')}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {active ? (
                  <span className="flex items-center gap-1 text-xs font-medium text-brand-700 dark:text-brand-300 px-2"><CheckCircle2 size={14} /> {t('Em uso', 'In use', 'En uso')}</span>
                ) : (
                  <button onClick={() => onSelect(c.id)} className="px-3 py-1.5 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300">
                    {t('Trabalhar neste', 'Work on this one', 'Trabajar en este')}
                  </button>
                )}
                {canManage && (
                  <>
                    <button onClick={() => openEdit(c)} aria-label={t(`Editar ${c.name}`, `Edit ${c.name}`, `Editar ${c.name}`)} className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><Pencil size={15} /></button>
                    <button
                      onClick={() => { setError(null); setRemoving(c); }}
                      disabled={clients.length <= 1}
                      aria-label={t(`Remover ${c.name}`, `Remove ${c.name}`, `Eliminar ${c.name}`)}
                      title={clients.length <= 1 ? t('A conta precisa de pelo menos um negócio', 'The account needs at least one business', 'La cuenta necesita al menos un negocio') : undefined}
                      className="p-2 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/20 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <Trash2 size={15} />
                    </button>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-fade-in">
          <DialogPanel onClose={() => setEditing(null)} labelledBy="dlg-client-edit" className="bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-slate-200 dark:border-slate-800 w-full max-w-md overflow-hidden">
            <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center">
              <h3 id="dlg-client-edit" className="font-bold text-lg text-slate-900 dark:text-white">{editing === 'new' ? t('Adicionar negócio', 'Add business', 'Añadir negocio') : t('Editar negócio', 'Edit business', 'Editar negocio')}</h3>
              <button onClick={() => setEditing(null)} aria-label={t('Fechar', 'Close', 'Cerrar')} className="text-slate-500 hover:text-slate-600 dark:hover:text-slate-300"><X size={20} /></button>
            </div>
            <form onSubmit={save} className="p-6 space-y-4">
              <div>
                <label htmlFor="agencyclie-173" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t('Nome do negócio', 'Business name', 'Nombre del negocio')}</label>
                <input id="agencyclie-173" value={form.name} maxLength={120} required onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputClass} placeholder={t('Ex.: Restaurante O Pátio', 'E.g.: O Pátio Restaurant', 'Ej.: Restaurante O Pátio')} />
              </div>
              <div>
                <label htmlFor="agencyclie-177" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t('Tipo', 'Type', 'Tipo')}</label>
                <select id="agencyclie-177" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className={inputClass}>
                  <option value="">{t('Selecione o tipo', 'Select the type', 'Seleccione el tipo')}</option>
                  {BUSINESS_TYPES.map((o) => <option key={o.value} value={o.value}>{optionText(o, lang)}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="agencyclie-184" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t('Tom de voz das respostas', 'Tone of voice for replies', 'Tono de voz de las respuestas')}</label>
                <select id="agencyclie-184" value={form.brandTone} onChange={(e) => setForm({ ...form, brandTone: e.target.value })} className={inputClass}>
                  {BRAND_TONES.map((o) => <option key={o.value} value={o.value}>{optionText(o, lang)}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="agencyclie-190" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t('Orientações para as respostas (opcional)', 'Reply guidelines (optional)', 'Pautas para las respuestas (opcional)')}</label>
                <textarea id="agencyclie-190" value={form.responseGuidelines} maxLength={2000} rows={3} onChange={(e) => setForm({ ...form, responseGuidelines: e.target.value })} className={inputClass} placeholder={t('Ex.: tratar o cliente por você; assinar como Equipa O Pátio', 'E.g.: address customers formally; sign as The O Pátio Team', 'Ej.: tratar al cliente de usted; firmar como Equipo O Pátio')} />
              </div>
              {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setEditing(null)} className="flex-1 px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition-colors">{t('Cancelar', 'Cancel', 'Cancelar')}</button>
                <button type="submit" disabled={busy} className="flex-1 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2">
                  {busy && <Loader2 className="w-4 h-4 animate-spin" />} {t('Guardar', 'Save', 'Guardar')}
                </button>
              </div>
            </form>
          </DialogPanel>
        </div>
      )}

      {removing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-fade-in">
          <DialogPanel onClose={() => setRemoving(null)} labelledBy="dlg-client-remove" className="bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-slate-200 dark:border-slate-800 w-full max-w-md p-6 space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="text-red-600 shrink-0 mt-0.5" size={20} />
              <div>
                <h3 id="dlg-client-remove" className="font-bold text-lg text-slate-900 dark:text-white">{t(`Remover «${removing.name}»?`, `Remove «${removing.name}»?`, `¿Eliminar «${removing.name}»?`)}</h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">{t('As avaliações, as respostas e as ligações às plataformas deste negócio são apagadas e não podem ser recuperadas.', 'This business’s reviews, replies and platform connections are deleted and cannot be recovered.', 'Las reseñas, respuestas y conexiones a plataformas de este negocio se borran y no se pueden recuperar.')}</p>
              </div>
            </div>
            {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
            <div className="flex gap-3">
              <button onClick={() => setRemoving(null)} className="flex-1 px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300">{t('Cancelar', 'Cancel', 'Cancelar')}</button>
              <button onClick={remove} disabled={busy} className="flex-1 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm font-medium flex items-center justify-center gap-2">
                {busy && <Loader2 className="w-4 h-4 animate-spin" />} {t('Remover', 'Remove', 'Eliminar')}
              </button>
            </div>
          </DialogPanel>
        </div>
      )}
    </div>
  );
};

export default AgencyClientsManager;
