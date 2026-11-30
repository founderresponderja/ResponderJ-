// Separador «Perfil e contas» do módulo Social (maqueta aprovada a 30/11/2026).
// Opção 3: perfil base da conta (Agência ou negócio único) + campos personalizados por negócio.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, Upload } from 'lucide-react';
import { notifyError, notifySuccess } from '../utils/notify';

type Field = 'avatar' | 'displayName' | 'tone' | 'language' | 'contact' | 'hashtags';
type Fields = Partial<Record<Field, string>>;
type Source = 'base' | 'own' | 'both' | 'business';
interface ProfileResponse { establishmentId: number | null; base: Fields; own: Fields | null; business?: Fields; effective: Fields; sources: Partial<Record<Field, Source>> }
interface Overview { businesses: { id: number; name: string; own: Field[] }[] }

export const PROFILE_TONES = [
  { value: 'professional', label: 'Profissional' }, { value: 'warm', label: 'Próximo e caloroso' },
  { value: 'humorous', label: 'Divertido' }, { value: 'urgent', label: 'Urgente' },
  { value: 'inspirational', label: 'Inspirador' }, { value: 'educational', label: 'Informativo' },
  { value: 'controversial', label: 'Provocador' },
];
export const PROFILE_LANGUAGES = [
  { value: 'pt-PT', label: 'Português (Portugal)' }, { value: 'pt-BR', label: 'Português (Brasil)' },
  { value: 'en', label: 'Inglês' }, { value: 'es', label: 'Espanhol' }, { value: 'fr', label: 'Francês' },
  { value: 'de', label: 'Alemão' }, { value: 'it', label: 'Italiano' },
];

const ACCOUNTS = [
  { key: 'facebook', name: 'Facebook', color: '#1877F2', short: 'f', status: 'test' as const, note: 'À espera da aprovação da Meta' },
  { key: 'instagram', name: 'Instagram', color: '#C13584', short: 'IG', status: 'test' as const, note: 'Liga-se através da página do Facebook' },
  { key: 'linkedin', name: 'LinkedIn', color: '#0A66C2', short: 'in', status: 'soon' as const, note: 'À espera da aprovação do LinkedIn' },
  { key: 'x', name: 'X', color: '#000000', short: 'X', status: 'soon' as const, note: 'À espera da aprovação do X' },
  { key: 'tiktok', name: 'TikTok', color: '#111111', short: 'TT', status: 'soon' as const, note: 'À espera da aprovação do TikTok' },
];

/** Reduz a imagem a 256x256 (recorte central) em JPEG, para guardar leve. */
async function resizeAvatar(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image(); i.onload = () => resolve(i); i.onerror = reject; i.src = url;
    });
    const size = 256; const side = Math.min(img.width, img.height);
    const canvas = document.createElement('canvas'); canvas.width = size; canvas.height = size;
    canvas.getContext('2d')!.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
    return canvas.toDataURL('image/jpeg', 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

const initials = (name?: string) => (name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

const Tag: React.FC<{ kind: Source | undefined; agency: boolean }> = ({ kind, agency }) => {
  if (kind === 'business') return <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">Do Perfil do negócio</span>;
  if (!agency || !kind) return null;
  if (kind === 'own') return <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">Deste negócio</span>;
  if (kind === 'both') return <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 border border-brand-100">Da Agência + deste negócio</span>;
  return <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 border border-brand-100">Da Agência</span>;
};

const SocialProfilePanel: React.FC<{
  api: (path: string, init?: RequestInit) => Promise<any>;
  establishmentId: number | null;
  isAgency: boolean;
  /** Perfil gravado: de que negócio (null = base) e o seu efetivo. */
  onSaved?: (saved: { establishmentId: number | null; effective: Fields }) => void;
}> = ({ api, establishmentId, isAgency, onSaved }) => {
  const [data, setData] = useState<ProfileResponse | null>(null);
  const [form, setForm] = useState<Fields>({});
  const [overview, setOverview] = useState<Overview | null>(null);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const editingBusiness = isAgency && establishmentId !== null;
  const editingBase = isAgency && establishmentId === null;
  const q = establishmentId !== null ? `?establishmentId=${establishmentId}` : '';

  const load = useCallback(async () => {
    try {
      const p: ProfileResponse = await api(`/api/social/profile${q}`);
      setData(p);
      setForm(editingBusiness ? { ...(p.own || {}) } : { ...p.base });
      if (editingBase) setOverview(await api('/api/social/profile/overview'));
    } catch (e: any) {
      notifyError(e?.message || 'Não foi possível carregar o perfil.');
    }
  }, [api, q, editingBusiness, editingBase]);

  useEffect(() => { load(); }, [load]);

  const save = async (fields: Record<string, string | null>) => {
    setSaving(true);
    try {
      const p: ProfileResponse = await api('/api/social/profile', { method: 'PUT', body: JSON.stringify({ establishmentId, fields }) });
      setData(p);
      setForm(editingBusiness ? { ...(p.own || {}) } : { ...p.base });
      onSaved?.({ establishmentId: p.establishmentId, effective: p.effective });
      notifySuccess(editingBase ? 'Perfil base guardado e aplicado aos negócios.' : 'Perfil guardado.');
      if (editingBase) setOverview(await api('/api/social/profile/overview'));
    } catch (e: any) {
      notifyError(e?.message || 'Não foi possível guardar.');
    } finally {
      setSaving(false);
    }
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const fields: Record<string, string | null> = {};
    (['displayName', 'tone', 'language', 'contact', 'hashtags'] as Field[]).forEach((k) => { fields[k] = (form[k] || '').trim() || null; });
    save(fields);
  };

  const onAvatar = async (file?: File) => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) return notifyError('A imagem tem mais de 2 MB.');
    try {
      save({ avatar: await resizeAvatar(file) });
    } catch {
      notifyError('Não foi possível ler a imagem.');
    }
  };

  if (!data) return <div className="py-10 flex justify-center"><Loader2 className="animate-spin text-brand-600" aria-label="A carregar" /></div>;

  const src = data.sources;
  const shown = (k: Field) => (editingBusiness ? (form[k] ?? '') : (form[k] ?? ''));
  const inheritedPlaceholder = (k: Field) => {
    if (editingBusiness && data.base[k]) return `Da Agência: ${data.base[k]}`;
    if (data.business?.[k]) return `Do Perfil do negócio: ${data.business[k]}`;
    return '';
  };
  const avatar = data.effective.avatar;
  const name = data.effective.displayName;

  const fieldHeader = (label: string, k: Field, htmlFor?: string) => (
    <div className="flex items-center gap-2 mb-1.5 mt-3">
      <label htmlFor={htmlFor} className="text-xs font-semibold text-slate-700 dark:text-slate-300">{label}</label>
      <Tag kind={src[k] === 'business' && form[k] ? undefined : src[k]} agency={editingBusiness} />
      {editingBusiness && data.own?.[k] && data.base[k] && (
        <button type="button" onClick={() => save({ [k]: null })} className="ml-auto text-[11.5px] text-brand-600 underline">Repor o da Agência</button>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      {editingBase && (
        <div className="rounded-xl border border-brand-100 bg-brand-50 text-brand-700 px-4 py-3 text-sm">
          Este é o <strong>perfil base da Agência</strong>. Aplica-se a todos os negócios que gere ({overview?.businesses.length ?? '…'}), exceto nos campos que cada negócio personalizou.
        </div>
      )}
      <div className="grid lg:grid-cols-2 gap-5">
        <form onSubmit={onSubmit} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <h3 className="text-base font-semibold">{editingBase ? 'Perfil base' : 'Perfil do negócio nas redes'}</h3>
          <p className="text-xs text-slate-500 mb-3">
            {editingBusiness ? 'Os campos vazios seguem o perfil base da Agência. Escreva um valor para o personalizar só neste negócio.'
              : 'Usado em todos os posts gerados: a IA escreve com este nome, contacto e hashtags.'}
          </p>

          {fieldHeader('Imagem de perfil', 'avatar')}
          <div className="flex items-center gap-4">
            {avatar
              ? <img src={avatar} alt="Imagem de perfil" className="w-16 h-16 rounded-full object-cover" />
              : <div className="w-16 h-16 rounded-full bg-brand-600 text-white flex items-center justify-center font-bold text-xl" aria-hidden>{initials(name)}</div>}
            <div>
              <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" id="social-avatar" onChange={(e) => onAvatar(e.target.files?.[0])} />
              <button type="button" onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold">
                <Upload size={14} aria-hidden /> {editingBusiness && !data.own?.avatar ? 'Personalizar imagem' : 'Carregar imagem'}
              </button>
              <p className="text-[11px] text-slate-500 mt-1">JPG, PNG ou WebP, até 2 MB. Fica quadrada (256 px).</p>
            </div>
          </div>

          {!editingBase && (<>
            {fieldHeader('Nome a mostrar', 'displayName', 'sp-name')}
            <input id="sp-name" maxLength={80} value={shown('displayName')} placeholder={inheritedPlaceholder('displayName') || 'Ex.: Restaurante O Lagar'}
              onChange={(e) => setForm((f) => ({ ...f, displayName: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm" />
          </>)}

          {fieldHeader('Tom por omissão', 'tone')}
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Tom por omissão">
            {PROFILE_TONES.map((t) => {
              const active = (form.tone || (editingBusiness ? data.base.tone : '') || data.business?.tone || '') === t.value;
              return (
                <button key={t.value} type="button" role="radio" aria-checked={active} onClick={() => setForm((f) => ({ ...f, tone: t.value }))}
                  className={`px-3 py-1.5 rounded-full text-xs border ${active ? (form.tone ? 'bg-brand-600 border-brand-600 text-white' : 'bg-brand-50 border-brand-300 text-brand-700') : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'}`}>
                  {t.label}
                </button>
              );
            })}
          </div>

          {fieldHeader('Língua por omissão', 'language', 'sp-lang')}
          <select id="sp-lang" value={form.language || ''} onChange={(e) => setForm((f) => ({ ...f, language: e.target.value }))}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm">
            <option value="">{editingBusiness && data.base.language ? `Da Agência (${PROFILE_LANGUAGES.find((l) => l.value === data.base.language)?.label})` : 'Português (Portugal)'}</option>
            {PROFILE_LANGUAGES.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
          </select>

          {!editingBase && (<>
            {fieldHeader('Contacto para reservas (a IA junta-o no fim quando faz sentido)', 'contact', 'sp-contact')}
            <input id="sp-contact" maxLength={200} value={shown('contact')} placeholder={inheritedPlaceholder('contact') || 'Ex.: Reservas: 219 000 000 · olagar.pt'}
              onChange={(e) => setForm((f) => ({ ...f, contact: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm" />
          </>)}

          {fieldHeader(editingBase ? 'Hashtags fixas em todos os negócios' : editingBusiness ? 'Hashtags fixas deste negócio (somam-se às da Agência)' : 'Hashtags fixas', 'hashtags', 'sp-tags')}
          <input id="sp-tags" maxLength={300} value={shown('hashtags')} placeholder={editingBusiness && data.base.hashtags ? `Da Agência: ${data.base.hashtags}` : 'Ex.: #OLagar #Sintra'}
            onChange={(e) => setForm((f) => ({ ...f, hashtags: e.target.value }))}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm" />

          <div className="flex justify-end mt-4">
            <button type="submit" disabled={saving} className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 disabled:opacity-60">
              {saving && <Loader2 size={14} className="animate-spin" aria-hidden />}
              {editingBase ? `Guardar e aplicar aos negócios` : 'Guardar perfil'}
            </button>
          </div>
        </form>

        {editingBase ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
            <h3 className="text-base font-semibold">Onde o perfil base está em uso</h3>
            <p className="text-xs text-slate-500 mb-3">Os campos personalizados num negócio não são alterados. Para editar um negócio, escolha-o no seletor «Negócio» e carregue em «Este negócio».</p>
            <table className="w-full text-xs">
              <thead><tr className="text-left text-slate-500 border-b border-slate-200 dark:border-slate-800"><th className="py-2 pr-2 font-semibold">Negócio</th><th className="py-2 pr-2 font-semibold">Imagem</th><th className="py-2 font-semibold">Tom</th></tr></thead>
              <tbody>
                {(overview?.businesses || []).map((b) => (
                  <tr key={b.id} className="border-b border-slate-100 dark:border-slate-800">
                    <td className="py-2 pr-2">{b.name}</td>
                    {(['avatar', 'tone'] as Field[]).map((k) => (
                      <td key={k} className="py-2 pr-2">
                        {b.own.includes(k)
                          ? <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">Própria</span>
                          : <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-brand-50 text-brand-700">Da Agência</span>}
                      </td>
                    ))}
                  </tr>
                ))}
                {overview && overview.businesses.length === 0 && <tr><td colSpan={3} className="py-3 text-slate-500">Ainda não há negócios.</td></tr>}
              </tbody>
            </table>
            <p className="text-xs text-slate-500 mt-3">As contas das redes são sempre <strong>de cada negócio</strong>: não se herdam, porque cada negócio publica na sua página.</p>
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
            <h3 className="text-base font-semibold">{editingBusiness ? 'Contas ligadas deste negócio' : 'Contas ligadas'}</h3>
            <p className="text-xs text-slate-500 mb-2">Para publicar e agendar diretamente. Até lá, copie o texto em «Criar posts».</p>
            <ul>
              {ACCOUNTS.map((a) => (
                <li key={a.key} className="flex items-center gap-3 py-2.5 border-b border-slate-100 dark:border-slate-800 last:border-0">
                  <span className="w-9 h-9 rounded-lg flex items-center justify-center text-white text-xs font-bold" style={{ background: a.color }} aria-hidden>{a.short}</span>
                  <div><p className="text-sm font-semibold">{a.name}</p><p className="text-[11.5px] text-slate-500">{a.note}</p></div>
                  <div className="ml-auto flex items-center gap-2">
                    {a.status === 'test'
                      ? <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">Em teste</span>
                      : <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-200 text-slate-500">Em breve</span>}
                    <button type="button" disabled aria-disabled="true" title="Disponível quando a rede aprovar a app" className="px-3 py-1.5 rounded-lg bg-slate-200 text-slate-400 text-xs font-semibold cursor-not-allowed">Ligar</button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
};

export default SocialProfilePanel;
