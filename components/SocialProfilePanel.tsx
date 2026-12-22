// Separador «Perfil e contas» do módulo Social (maqueta aprovada a 30/11/2026).
// Opção 3: perfil base da conta (Agência ou negócio único) + campos personalizados por negócio.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useT } from '../utils/i18n';
import { Loader2, Upload } from 'lucide-react';
import { notifyError, notifySuccess } from '../utils/notify';
import { setasNoGrupo } from '../utils/teclado';

type Field = 'avatar' | 'displayName' | 'tone' | 'language' | 'contact' | 'hashtags';
type Fields = Partial<Record<Field, string>>;
type Source = 'base' | 'own' | 'both' | 'business';
interface ProfileResponse { establishmentId: number | null; base: Fields; own: Fields | null; business?: Fields; effective: Fields; sources: Partial<Record<Field, Source>> }
interface Overview { businesses: { id: number; name: string; own: Field[] }[] }

type T = (pt: string, en: string, es: string) => string;
const profileTones = (t: T) => [
  { value: 'professional', label: t('Profissional', 'Professional', 'Profesional') }, { value: 'warm', label: t('Próximo e caloroso', 'Friendly and warm', 'Cercano y cálido') },
  { value: 'humorous', label: t('Divertido', 'Fun', 'Divertido') }, { value: 'urgent', label: t('Urgente', 'Urgent', 'Urgente') },
  { value: 'inspirational', label: t('Inspirador', 'Inspiring', 'Inspirador') }, { value: 'educational', label: t('Informativo', 'Informative', 'Informativo') },
  { value: 'controversial', label: t('Provocador', 'Provocative', 'Provocador') },
];
const profileLanguages = (t: T) => [
  { value: 'pt-PT', label: t('Português (Portugal)', 'Portuguese (Portugal)', 'Portugués (Portugal)') }, { value: 'pt-BR', label: t('Português (Brasil)', 'Portuguese (Brazil)', 'Portugués (Brasil)') },
  { value: 'en', label: t('Inglês', 'English', 'Inglés') }, { value: 'es', label: t('Espanhol', 'Spanish', 'Español') }, { value: 'fr', label: t('Francês', 'French', 'Francés') },
  { value: 'de', label: t('Alemão', 'German', 'Alemán') }, { value: 'it', label: t('Italiano', 'Italian', 'Italiano') },
];

const waiting = (t: T, who: string) => t(`À espera da aprovação ${who === 'Meta' ? 'da' : 'do'} ${who}`, `Waiting for ${who} approval`, `A la espera de la aprobación de ${who}`);
const accounts = (t: T) => [
  { key: 'facebook', name: 'Facebook', color: '#1877F2', short: 'f', status: 'test' as const, note: waiting(t, 'Meta') },
  { key: 'instagram', name: 'Instagram', color: '#C13584', short: 'IG', status: 'test' as const, note: t('Liga-se através da página do Facebook', 'Connects through the Facebook page', 'Se conecta a través de la página de Facebook') },
  { key: 'linkedin', name: 'LinkedIn', color: '#0A66C2', short: 'in', status: 'soon' as const, note: waiting(t, 'LinkedIn') },
  { key: 'x', name: 'X', color: '#000000', short: 'X', status: 'soon' as const, note: waiting(t, 'X') },
  { key: 'tiktok', name: 'TikTok', color: '#111111', short: 'TT', status: 'soon' as const, note: waiting(t, 'TikTok') },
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
  const t = useT();
  if (kind === 'business') return <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">{t('Do Perfil do negócio', 'From the Business profile', 'Del Perfil del negocio')}</span>;
  if (!agency || !kind) return null;
  if (kind === 'own') return <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">{t('Deste negócio', 'This business', 'De este negocio')}</span>;
  if (kind === 'both') return <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 border border-brand-100">{t('Da Agência + deste negócio', 'Agency + this business', 'De la Agencia + de este negocio')}</span>;
  return <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 border border-brand-100">{t('Da Agência', 'From the Agency', 'De la Agencia')}</span>;
};

const SocialProfilePanel: React.FC<{
  api: (path: string, init?: RequestInit) => Promise<any>;
  establishmentId: number | null;
  isAgency: boolean;
  /** Perfil gravado: de que negócio (null = base) e o seu efetivo. */
  onSaved?: (saved: { establishmentId: number | null; effective: Fields }) => void;
}> = ({ api, establishmentId, isAgency, onSaved }) => {
  const t = useT();
  const PROFILE_TONES = profileTones(t);
  const PROFILE_LANGUAGES = profileLanguages(t);
  const ACCOUNTS = accounts(t);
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
      notifyError(e?.message || t('Não foi possível carregar o perfil.', 'Could not load the profile.', 'No se pudo cargar el perfil.'));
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
      notifySuccess(editingBase ? t('Perfil base guardado e aplicado aos negócios.', 'Base profile saved and applied to the businesses.', 'Perfil base guardado y aplicado a los negocios.') : t('Perfil guardado.', 'Profile saved.', 'Perfil guardado.'));
      if (editingBase) setOverview(await api('/api/social/profile/overview'));
    } catch (e: any) {
      notifyError(e?.message || t('Não foi possível guardar.', 'Could not save.', 'No se pudo guardar.'));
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
    if (file.size > 2 * 1024 * 1024) return notifyError(t('A imagem tem mais de 2 MB.', 'The image is larger than 2 MB.', 'La imagen supera los 2 MB.'));
    try {
      save({ avatar: await resizeAvatar(file) });
    } catch {
      notifyError(t('Não foi possível ler a imagem.', 'Could not read the image.', 'No se pudo leer la imagen.'));
    }
  };

  if (!data) return <div className="py-10 flex justify-center"><Loader2 className="animate-spin text-brand-600" aria-label={t('A carregar', 'Loading', 'Cargando')} /></div>;

  const src = data.sources;
  const shown = (k: Field) => (editingBusiness ? (form[k] ?? '') : (form[k] ?? ''));
  const inheritedPlaceholder = (k: Field) => {
    if (editingBusiness && data.base[k]) return `${t('Da Agência', 'From the Agency', 'De la Agencia')}: ${data.base[k]}`;
    if (data.business?.[k]) return `${t('Do Perfil do negócio', 'From the Business profile', 'Del Perfil del negocio')}: ${data.business[k]}`;
    return '';
  };
  const avatar = data.effective.avatar;
  const name = data.effective.displayName;

  const fieldHeader = (label: string, k: Field, htmlFor?: string) => (
    <div className="flex items-center gap-2 mb-1.5 mt-3">
      <label htmlFor={htmlFor} className="text-xs font-semibold text-slate-700 dark:text-slate-300">{label}</label>
      <Tag kind={src[k] === 'business' && form[k] ? undefined : src[k]} agency={editingBusiness} />
      {editingBusiness && data.own?.[k] && data.base[k] && (
        <button type="button" onClick={() => save({ [k]: null })} className="ml-auto text-[11.5px] text-brand-600 underline">{t('Repor o da Agência', 'Restore the Agency one', 'Restaurar el de la Agencia')}</button>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      {editingBase && (
        <div className="rounded-xl border border-brand-100 bg-brand-50 text-brand-700 px-4 py-3 text-sm">
          {t('Este é o', 'This is the', 'Este es el')} <strong>{t('perfil base da Agência', 'Agency base profile', 'perfil base de la Agencia')}</strong>. {t(`Aplica-se a todos os negócios que gere (${overview?.businesses.length ?? '…'}), exceto nos campos que cada negócio personalizou.`, `It applies to all the businesses you manage (${overview?.businesses.length ?? '…'}), except for fields each business customised.`, `Se aplica a todos los negocios que gestiona (${overview?.businesses.length ?? '…'}), salvo en los campos que cada negocio personalizó.`)}
        </div>
      )}
      <div className="grid lg:grid-cols-2 gap-5">
        <form onSubmit={onSubmit} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <h3 className="text-base font-semibold">{editingBase ? t('Perfil base', 'Base profile', 'Perfil base') : t('Perfil do negócio nas redes', 'Business profile on social media', 'Perfil del negocio en redes')}</h3>
          <p className="text-xs text-slate-500 mb-3">
            {editingBusiness ? t('Os campos vazios seguem o perfil base da Agência. Escreva um valor para o personalizar só neste negócio.', 'Empty fields follow the Agency base profile. Type a value to customise it for this business only.', 'Los campos vacíos siguen el perfil base de la Agencia. Escriba un valor para personalizarlo solo en este negocio.')
              : t('Usado em todos os posts gerados: a IA escreve com este nome, contacto e hashtags.', 'Used in every generated post: the AI writes with this name, contact and hashtags.', 'Se usa en todos los posts generados: la IA escribe con este nombre, contacto y hashtags.')}
          </p>

          {fieldHeader(t('Imagem de perfil', 'Profile picture', 'Imagen de perfil'), 'avatar')}
          <div className="flex items-center gap-4">
            {avatar
              ? <img src={avatar} alt={t('Imagem de perfil', 'Profile picture', 'Imagen de perfil')} className="w-16 h-16 rounded-full object-cover" />
              : <div className="w-16 h-16 rounded-full bg-brand-600 text-white flex items-center justify-center font-bold text-xl" aria-hidden>{initials(name)}</div>}
            <div>
              <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" id="social-avatar" aria-label={t('Imagem de perfil (PNG, JPEG ou WebP)', 'Profile picture (PNG, JPEG or WebP)', 'Imagen de perfil (PNG, JPEG o WebP)')} onChange={(e) => onAvatar(e.target.files?.[0])} />
              <button type="button" onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold">
                <Upload size={14} aria-hidden /> {editingBusiness && !data.own?.avatar ? t('Personalizar imagem', 'Customise picture', 'Personalizar imagen') : t('Carregar imagem', 'Upload picture', 'Subir imagen')}
              </button>
              <p className="text-[11px] text-slate-500 mt-1">{t('JPG, PNG ou WebP, até 2 MB. Fica quadrada (256 px).', 'JPG, PNG or WebP, up to 2 MB. It becomes square (256 px).', 'JPG, PNG o WebP, hasta 2 MB. Queda cuadrada (256 px).')}</p>
            </div>
          </div>

          {!editingBase && (<>
            {fieldHeader(t('Nome a mostrar', 'Display name', 'Nombre a mostrar'), 'displayName', 'sp-name')}
            <input id="sp-name" maxLength={80} value={shown('displayName')} placeholder={inheritedPlaceholder('displayName') || t('Ex.: Restaurante O Lagar', 'E.g.: O Lagar Restaurant', 'Ej.: Restaurante O Lagar')}
              onChange={(e) => setForm((f) => ({ ...f, displayName: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm" />
          </>)}

          {fieldHeader(t('Tom por omissão', 'Default tone', 'Tono por defecto'), 'tone')}
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={t('Tom por omissão', 'Default tone', 'Tono por defecto')}>
            {PROFILE_TONES.map((x, i) => {
              const escolhido = form.tone || (editingBusiness ? data.base.tone : '') || data.business?.tone || '';
              const active = escolhido === x.value;
              // Sem nenhum tom escolhido, o Tab entra pelo primeiro.
              const noTab = active || (i === 0 && !PROFILE_TONES.some((y) => y.value === escolhido));
              return (
                <button key={x.value} type="button" role="radio" aria-checked={active} tabIndex={noTab ? 0 : -1} onKeyDown={setasNoGrupo} onClick={() => setForm((f) => ({ ...f, tone: x.value }))}
                  className={`px-3 py-1.5 rounded-full text-xs border ${active ? (form.tone ? 'bg-brand-600 border-brand-600 text-white' : 'bg-brand-50 border-brand-300 text-brand-700') : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'}`}>
                  {x.label}
                </button>
              );
            })}
          </div>

          {fieldHeader(t('Língua por omissão', 'Default language', 'Idioma por defecto'), 'language', 'sp-lang')}
          <select id="sp-lang" value={form.language || ''} onChange={(e) => setForm((f) => ({ ...f, language: e.target.value }))}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm">
            <option value="">{editingBusiness && data.base.language ? `${t('Da Agência', 'From the Agency', 'De la Agencia')} (${PROFILE_LANGUAGES.find((l) => l.value === data.base.language)?.label})` : PROFILE_LANGUAGES[0].label}</option>
            {PROFILE_LANGUAGES.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
          </select>

          {!editingBase && (<>
            {fieldHeader(t('Contacto para reservas (a IA junta-o no fim quando faz sentido)', 'Booking contact (the AI adds it at the end when it makes sense)', 'Contacto para reservas (la IA lo añade al final cuando tiene sentido)'), 'contact', 'sp-contact')}
            <input id="sp-contact" maxLength={200} value={shown('contact')} placeholder={inheritedPlaceholder('contact') || t('Ex.: Reservas: 219 000 000 · olagar.pt', 'E.g.: Bookings: 219 000 000 · olagar.pt', 'Ej.: Reservas: 219 000 000 · olagar.pt')}
              onChange={(e) => setForm((f) => ({ ...f, contact: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm" />
          </>)}

          {fieldHeader(editingBase ? t('Hashtags fixas em todos os negócios', 'Fixed hashtags in every business', 'Hashtags fijos en todos los negocios') : editingBusiness ? t('Hashtags fixas deste negócio (somam-se às da Agência)', 'Fixed hashtags for this business (added to the Agency ones)', 'Hashtags fijos de este negocio (se suman a los de la Agencia)') : t('Hashtags fixas', 'Fixed hashtags', 'Hashtags fijos'), 'hashtags', 'sp-tags')}
          <input id="sp-tags" maxLength={300} value={shown('hashtags')} placeholder={editingBusiness && data.base.hashtags ? `${t('Da Agência', 'From the Agency', 'De la Agencia')}: ${data.base.hashtags}` : t('Ex.: #OLagar #Sintra', 'E.g.: #OLagar #Sintra', 'Ej.: #OLagar #Sintra')}
            onChange={(e) => setForm((f) => ({ ...f, hashtags: e.target.value }))}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm" />

          <div className="flex justify-end mt-4">
            <button type="submit" disabled={saving} className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 disabled:opacity-60">
              {saving && <Loader2 size={14} className="animate-spin" aria-hidden />}
              {editingBase ? t('Guardar e aplicar aos negócios', 'Save and apply to the businesses', 'Guardar y aplicar a los negocios') : t('Guardar perfil', 'Save profile', 'Guardar perfil')}
            </button>
          </div>
        </form>

        {editingBase ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
            <h3 className="text-base font-semibold">{t('Onde o perfil base está em uso', 'Where the base profile is in use', 'Dónde se usa el perfil base')}</h3>
            <p className="text-xs text-slate-500 mb-3">{t('Os campos personalizados num negócio não são alterados. Para editar um negócio, escolha-o no seletor «Negócio» e carregue em «Este negócio».', 'Fields customised in a business are not changed. To edit a business, choose it in the «Business» selector and press «This business».', 'Los campos personalizados en un negocio no se modifican. Para editar un negocio, elíjalo en el selector «Negocio» y pulse «Este negocio».')}</p>
            <table className="w-full text-xs">
              <thead><tr className="text-left text-slate-500 border-b border-slate-200 dark:border-slate-800"><th className="py-2 pr-2 font-semibold">{t('Negócio', 'Business', 'Negocio')}</th><th className="py-2 pr-2 font-semibold">{t('Imagem', 'Picture', 'Imagen')}</th><th className="py-2 font-semibold">{t('Tom', 'Tone', 'Tono')}</th></tr></thead>
              <tbody>
                {(overview?.businesses || []).map((b) => (
                  <tr key={b.id} className="border-b border-slate-100 dark:border-slate-800">
                    <td className="py-2 pr-2">{b.name}</td>
                    {(['avatar', 'tone'] as Field[]).map((k) => (
                      <td key={k} className="py-2 pr-2">
                        {b.own.includes(k)
                          ? <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">{t('Própria', 'Own', 'Propia')}</span>
                          : <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-brand-50 text-brand-700">{t('Da Agência', 'From the Agency', 'De la Agencia')}</span>}
                      </td>
                    ))}
                  </tr>
                ))}
                {overview && overview.businesses.length === 0 && <tr><td colSpan={3} className="py-3 text-slate-500">{t('Ainda não há negócios.', 'No businesses yet.', 'Aún no hay negocios.')}</td></tr>}
              </tbody>
            </table>
            <p className="text-xs text-slate-500 mt-3">{t('As contas das redes são sempre', 'Social accounts always belong to', 'Las cuentas de redes son siempre')} <strong>{t('de cada negócio', 'each business', 'de cada negocio')}</strong>: {t('não se herdam, porque cada negócio publica na sua página.', 'they are not inherited, because each business posts on its own page.', 'no se heredan, porque cada negocio publica en su página.')}</p>
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
            <h3 className="text-base font-semibold">{editingBusiness ? t('Contas ligadas deste negócio', 'Connected accounts for this business', 'Cuentas conectadas de este negocio') : t('Contas ligadas', 'Connected accounts', 'Cuentas conectadas')}</h3>
            <p className="text-xs text-slate-500 mb-2">{t('Para publicar e agendar diretamente. Até lá, copie o texto em «Criar posts».', 'To post and schedule directly. Until then, copy the text in «Create posts».', 'Para publicar y programar directamente. Hasta entonces, copie el texto en «Crear posts».')}</p>
            <ul>
              {ACCOUNTS.map((a) => (
                <li key={a.key} className="flex items-center gap-3 py-2.5 border-b border-slate-100 dark:border-slate-800 last:border-0">
                  <span className="w-9 h-9 rounded-lg flex items-center justify-center text-white text-xs font-bold" style={{ background: a.color }} aria-hidden>{a.short}</span>
                  <div><p className="text-sm font-semibold">{a.name}</p><p className="text-[11.5px] text-slate-500">{a.note}</p></div>
                  <div className="ml-auto flex items-center gap-2">
                    {a.status === 'test'
                      ? <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">{t('Em teste', 'In testing', 'En pruebas')}</span>
                      : <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300">{t('Em breve', 'Coming soon', 'Próximamente')}</span>}
                    <button type="button" disabled aria-disabled="true" title={t('Disponível quando a rede aprovar a app', 'Available when the network approves the app', 'Disponible cuando la red apruebe la app')} className="px-3 py-1.5 rounded-lg bg-slate-200 text-slate-500 text-xs font-semibold cursor-not-allowed">{t('Ligar', 'Connect', 'Conectar')}</button>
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
