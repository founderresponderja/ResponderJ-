// Módulo Social: textos (e imagens) para LinkedIn, X, Instagram, Facebook e TikTok a partir de uma
// ideia. Maqueta aprovada a 30/11/2026 (Responder-Ja-Social-maqueta.png). Servidor: server/routes/social.ts.
import React, { useCallback, useEffect, useState } from 'react';
import { useT, useLang, localeOf } from '../utils/i18n';
import { SOCIAL_OPEN_KEY } from './ReviewToPostModal';
import { Copy, Download, ImageIcon, Languages, Loader2, RefreshCw, Plus, AlertTriangle } from 'lucide-react';
import { useAuth } from '@clerk/clerk-react';
import { buildAuthHeaders } from '../utils/api';
import { notifyError, notifySuccess } from '../utils/notify';
import SocialProfilePanel from './SocialProfilePanel';
import SocialImagesPanel from './SocialImagesPanel';
import { downloadBlob, fetchBytes, makeZip, type ZipEntry } from '../utils/zip';
import { extensionFor, postTextFiles, safeName } from '../shared/social-export';
import { defaultsAfterProfileSave } from '../shared/social-defaults';

type Platform = 'linkedin' | 'twitter' | 'instagram' | 'facebook' | 'tiktok';
interface Draft { platform: Platform; label: string; content: string; imagePrompt: string; imageDescription?: string; aspectRatio: string; truncated: boolean }
interface HistoryItem { id: number; idea: string; tone: string; language: string; createdAt: string; drafts: Draft[] }
interface Usage { used: number; limit: number; remaining: number; periodStart: string }

type T = (pt: string, en: string, es: string) => string;
const tones = (t: T): { value: string; label: string }[] => [
  { value: 'professional', label: t('Profissional', 'Professional', 'Profesional') },
  { value: 'warm', label: t('Próximo e caloroso', 'Friendly and warm', 'Cercano y cálido') },
  { value: 'humorous', label: t('Divertido', 'Fun', 'Divertido') },
  { value: 'urgent', label: t('Urgente', 'Urgent', 'Urgente') },
  { value: 'inspirational', label: t('Inspirador', 'Inspiring', 'Inspirador') },
  { value: 'educational', label: t('Informativo', 'Informative', 'Informativo') },
  { value: 'controversial', label: t('Provocador', 'Provocative', 'Provocador') },
];

const languages = (t: T): { value: string; label: string }[] => [
  { value: 'pt-PT', label: t('Português (Portugal)', 'Portuguese (Portugal)', 'Portugués (Portugal)') },
  { value: 'pt-BR', label: t('Português (Brasil)', 'Portuguese (Brazil)', 'Portugués (Brasil)') },
  { value: 'en', label: t('Inglês', 'English', 'Inglés') },
  { value: 'es', label: t('Espanhol', 'Spanish', 'Español') },
  { value: 'fr', label: t('Francês', 'French', 'Francés') },
  { value: 'de', label: t('Alemão', 'German', 'Alemán') },
  { value: 'it', label: t('Italiano', 'Italian', 'Italiano') },
];

const MAX_CHARS: Record<Platform, number> = { linkedin: 3000, twitter: 280, instagram: 2200, facebook: 5000, tiktok: 2200 };
const ASPECT_CLASS: Record<string, string> = { '1:1': 'aspect-square', '4:3': 'aspect-[4/3]', '16:9': 'aspect-video', '9:16': 'aspect-[9/16] max-h-80 mx-auto' };
const IDEA_MAX = 1000;

const nextMonthStart = (periodStart: string, locale: string) => {
  const d = new Date(periodStart);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)).toLocaleDateString(locale, { day: 'numeric', month: 'long', timeZone: 'UTC' });
};

const SocialPage: React.FC<{ onGoToPlans?: () => void; establishmentId?: number | null; isAgency?: boolean }> = ({ onGoToPlans, establishmentId = null, isAgency = false }) => {
  const t = useT();
  const locale = localeOf(useLang());
  const TONES = tones(t);
  const TONE_LABEL: Record<string, string> = Object.fromEntries(TONES.map((x) => [x.value, x.label]));
  const LANGUAGES = languages(t);
  const formatDay = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: '2-digit', month: '2-digit' });
  const [section, setSection] = useState<'create' | 'images' | 'profile'>('create');
  // Agência: no separador «Perfil e contas» escolhe-se entre o perfil base e o negócio do seletor.
  const [profileScope, setProfileScope] = useState<'base' | 'business'>(establishmentId !== null ? 'business' : 'base');
  const { getToken } = useAuth();
  const [idea, setIdea] = useState('');
  const [tone, setTone] = useState('warm');
  const [language, setLanguage] = useState('pt-PT');
  const [usage, setUsage] = useState<Usage | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [current, setCurrent] = useState<HistoryItem | null>(null);
  const [tab, setTab] = useState<Platform>('instagram');
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [images, setImages] = useState<Record<string, string>>({});
  const [imageAlts, setImageAlts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<'generate' | 'image' | 'translate' | 'export' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [translateTo, setTranslateTo] = useState('en');

  const api = useCallback(async (path: string, init: RequestInit = {}) => {
    const headers = await buildAuthHeaders({ getToken });
    const res = await fetch(path, { ...init, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err: any = new Error(data?.message || t('O pedido falhou.', 'The request failed.', 'La solicitud ha fallado.'));
      err.code = data?.code;
      throw err;
    }
    return data;
  }, [getToken]);

  const loadMeta = useCallback(async () => {
    try {
      const q = establishmentId !== null ? `?establishmentId=${establishmentId}` : '';
      const [u, h, p] = await Promise.all([api('/api/social/usage'), api('/api/social/history?limit=10'), api(`/api/social/profile${q}`)]);
      setUsage(u);
      setHistory(h);
      if (p?.effective?.tone) setTone(p.effective.tone);
      if (p?.effective?.language) setLanguage(p.effective.language);
    } catch (e: any) {
      notifyError(e?.message || t('Não foi possível carregar o módulo.', 'Could not load the module.', 'No se pudo cargar el módulo.'));
    }
  }, [api, establishmentId]);

  useEffect(() => { loadMeta(); }, [loadMeta]);

  // RJ-16.1: vindo de «Transformar em post» na Caixa de entrada, abre logo os textos criados.
  useEffect(() => {
    let raw: string | null = null;
    try { raw = sessionStorage.getItem(SOCIAL_OPEN_KEY); sessionStorage.removeItem(SOCIAL_OPEN_KEY); } catch { /* sem armazenamento */ }
    if (!raw) return;
    try {
      const item = JSON.parse(raw) as HistoryItem;
      if (item?.drafts?.length) { setSection('create'); openItem(item); }
    } catch { /* ignorado */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Depois de gravar um perfil: os posts usam o perfil efetivo do negócio da criação, que pode
  // não ser o gravado (ex.: a Agência gravou o perfil base e o negócio tem tom próprio).
  const applySavedProfile = useCallback(async (saved: { establishmentId: number | null; effective: { tone?: string; language?: string } }) => {
    const decision = defaultsAfterProfileSave(establishmentId, saved);
    let defaults = decision.kind === 'apply' ? decision.defaults : null;
    if (decision.kind === 'refetch') {
      try {
        const q = decision.establishmentId !== null ? `?establishmentId=${decision.establishmentId}` : '';
        defaults = (await api(`/api/social/profile${q}`))?.effective || {};
      } catch {
        return;
      }
    }
    if (defaults?.tone) setTone(defaults.tone);
    if (defaults?.language) setLanguage(defaults.language);
  }, [api, establishmentId]);

  const limitReached = !!usage && usage.limit !== -1 && usage.used >= usage.limit;

  const openItem = (item: HistoryItem) => {
    setCurrent(item);
    setTexts(Object.fromEntries(item.drafts.map((d) => [d.platform, d.content])));
    setImages({});
    setError(null);
  };

  const generate = async () => {
    setBusy('generate');
    setError(null);
    try {
      const data = await api('/api/social/generate', { method: 'POST', body: JSON.stringify({ idea, tone, language, establishmentId }) });
      const item: HistoryItem = { id: data.id, idea, tone, language, createdAt: data.createdAt, drafts: data.drafts };
      openItem(item);
      setHistory((h) => [item, ...h].slice(0, 10));
      await loadMeta();
    } catch (e: any) {
      if (e?.code === 'social_monthly_limit') await loadMeta();
      else setError(e?.message || t('Não foi possível gerar agora.', 'Could not generate right now.', 'No se pudo generar ahora.'));
    } finally {
      setBusy(null);
    }
  };

  const draft = current?.drafts.find((d) => d.platform === tab);
  const text = texts[tab] ?? '';
  const count = text.length;
  const over = count > MAX_CHARS[tab];

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      notifySuccess(t('Texto copiado.', 'Text copied.', 'Texto copiado.'));
    } catch {
      notifyError(t('Não foi possível copiar. Selecione o texto e copie à mão.', 'Could not copy. Select the text and copy it manually.', 'No se pudo copiar. Seleccione el texto y cópielo a mano.'));
    }
  };

  const translate = async () => {
    setBusy('translate');
    try {
      const data = await api('/api/social/translate', { method: 'POST', body: JSON.stringify({ text, language: translateTo }) });
      setTexts((t) => ({ ...t, [tab]: data.text }));
      notifySuccess(t('Texto traduzido.', 'Text translated.', 'Texto traducido.'));
    } catch (e: any) {
      notifyError(e?.message || t('Não foi possível traduzir.', 'Could not translate.', 'No se pudo traducir.'));
    } finally {
      setBusy(null);
    }
  };

  // Exportação (maqueta aprovada a 30/11/2026).
  const downloadImage = async () => {
    if (!draft || !images[tab]) return;
    try {
      const { bytes, mime } = await fetchBytes(images[tab]);
      downloadBlob(new Blob([bytes], { type: mime }), `${safeName(current?.idea || 'post', 30)}-${safeName(draft.label, 12)}.${extensionFor(mime)}`);
    } catch (e: any) { notifyError(e?.message || t('Não foi possível descarregar a imagem.', 'Could not download the image.', 'No se pudo descargar la imagen.')); }
  };

  const exportAll = async () => {
    if (!current) return;
    setBusy('export');
    try {
      const entries: ZipEntry[] = postTextFiles(current.idea, current.drafts, texts).map((f) => ({ name: f.name, text: f.text }));
      for (const d of current.drafts) {
        const url = images[d.platform];
        if (!url) continue;
        const { bytes, mime } = await fetchBytes(url);
        const base = `${safeName(current.idea, 30)}-${safeName(d.label, 12)}`;
        entries.push({ name: `${base}.${extensionFor(mime)}`, bytes });
        if (imageAlts[d.platform]) entries.push({ name: `${base}-texto-alternativo.txt`, text: imageAlts[d.platform] });
      }
      downloadBlob(makeZip(entries), `${safeName(current.idea, 30)}-posts.zip`);
    } catch (e: any) { notifyError(e?.message || t('Não foi possível criar o ZIP.', 'Could not create the ZIP.', 'No se pudo crear el ZIP.')); } finally { setBusy(null); }
  };

  const makeImage = async () => {
    if (!draft) return;
    setBusy('image');
    try {
      const data = await api('/api/social/image', { method: 'POST', body: JSON.stringify({ prompt: draft.imagePrompt, aspectRatio: draft.aspectRatio, language, network: draft.label }) });
      setImages((i) => ({ ...i, [tab]: data.imageUrl }));
      setImageAlts((a) => ({ ...a, [tab]: data.altText || '' }));
      await loadMeta();
    } catch (e: any) {
      if (e?.code === 'social_monthly_limit') await loadMeta();
      notifyError(e?.message || t('Não foi possível gerar a imagem.', 'Could not generate the image.', 'No se pudo generar la imagen.'));
    } finally {
      setBusy(null);
    }
  };

  const usagePct = usage && usage.limit > 0 ? Math.min(100, Math.round((usage.used / usage.limit) * 100)) : 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">{t('Redes sociais', 'Social media', 'Redes sociales')}</h2>
          <p className="text-sm text-slate-500 mt-1">
            {current
              ? `«${current.idea.length > 60 ? `${current.idea.slice(0, 60)}…` : current.idea}» · ${TONE_LABEL[current.tone] || current.tone}`
              : t('Escreva uma ideia e a IA prepara o post para LinkedIn, X, Instagram, Facebook e TikTok.', 'Write an idea and the AI prepares the post for LinkedIn, X, Instagram, Facebook and TikTok.', 'Escriba una idea y la IA prepara el post para LinkedIn, X, Instagram, Facebook y TikTok.')}
          </p>
        </div>
        {usage && usage.limit !== -1 && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 min-w-[220px]" aria-live="polite">
            <div className="flex justify-between text-[11px] font-bold uppercase tracking-wide text-slate-500">
              <span>{t('Gerações este mês', 'Generations this month', 'Generaciones este mes')}</span>
              <span className={limitReached ? 'text-amber-700' : ''}>{usage.used} {t('de', 'of', 'de')} {usage.limit}</span>
            </div>
            <div className="h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full mt-1.5 overflow-hidden">
              <div className={`h-full ${limitReached ? 'bg-amber-500' : 'bg-brand-500'}`} style={{ width: `${usagePct}%` }} />
            </div>
          </div>
        )}
      </div>

      <div role="tablist" aria-label={t('Secções', 'Sections', 'Secciones')} className="flex gap-1 border-b border-slate-200 dark:border-slate-800">
        {([['create', t('Criar posts', 'Create posts', 'Crear posts')], ['images', t('Imagens', 'Images', 'Imágenes')], ['profile', t('Perfil e contas', 'Profile and accounts', 'Perfil y cuentas')]] as const).map(([key, label]) => (
          <button key={key} role="tab" type="button" aria-selected={section === key} onClick={() => setSection(key)}
            className={`px-3.5 py-2 text-sm -mb-px border-b-2 ${section === key ? 'border-brand-600 text-brand-700 font-semibold' : 'border-transparent text-slate-500 hover:text-slate-700'}`}>
            {label}
          </button>
        ))}
      </div>

      {section === 'profile' && isAgency && (
        <div role="radiogroup" aria-label={t('Que perfil editar', 'Which profile to edit', 'Qué perfil editar')} className="inline-flex rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-1 gap-1">
          {([['base', t('Perfil base da Agência', 'Agency base profile', 'Perfil base de la Agencia')], ['business', t('Este negócio', 'This business', 'Este negocio')]] as const).map(([key, label]) => {
            const disabled = key === 'business' && establishmentId === null;
            return (
              <button key={key} type="button" role="radio" aria-checked={profileScope === key} disabled={disabled}
                onClick={() => setProfileScope(key)}
                title={disabled ? t('Escolha um negócio no seletor «Negócio»', 'Choose a business in the «Business» selector', 'Elija un negocio en el selector «Negocio»') : undefined}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${profileScope === key ? 'bg-brand-600 text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'} disabled:opacity-40 disabled:cursor-not-allowed`}>
                {label}
              </button>
            );
          })}
        </div>
      )}

      {section === 'images' && <SocialImagesPanel api={api} />}

      {section === 'profile' && (
        <SocialProfilePanel key={`${profileScope}-${establishmentId ?? 'none'}`} api={api}
          establishmentId={isAgency && profileScope === 'base' ? null : establishmentId} isAgency={isAgency}
          onSaved={applySavedProfile} />
      )}

      {section === 'create' && limitReached && usage && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 text-amber-900 px-4 py-3 text-sm" role="status">
          <p className="font-semibold">{t(`Chegou às ${usage.limit} gerações do seu plano este mês.`, `You have reached your plan's ${usage.limit} generations this month.`, `Ha llegado a las ${usage.limit} generaciones de su plan este mes.`)}</p>
          <p>{t(`Volta a ter ${usage.limit} a ${nextMonthStart(usage.periodStart, locale)}. Os textos já gerados continuam em «Gerações anteriores».`, `You get ${usage.limit} again on ${nextMonthStart(usage.periodStart, locale)}. Texts already generated stay in «Previous generations».`, `Vuelve a tener ${usage.limit} el ${nextMonthStart(usage.periodStart, locale)}. Los textos ya generados siguen en «Generaciones anteriores».`)}</p>
          {onGoToPlans && (
            <button type="button" onClick={onGoToPlans} className="mt-2 px-3 py-1.5 rounded-lg bg-brand-600 text-white text-xs font-semibold hover:bg-brand-700">{t('Ver planos', 'See plans', 'Ver planes')}</button>
          )}
        </div>
      )}

      {section === 'create' && (
      <div className="grid lg:grid-cols-[1fr_250px] gap-5">
        <div className="space-y-4">
          {!current && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
              <div>
                <label htmlFor="social-idea" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">{t('A sua ideia', 'Your idea', 'Su idea')}</label>
                <textarea
                  id="social-idea" value={idea} maxLength={IDEA_MAX} rows={4}
                  onChange={(e) => setIdea(e.target.value)}
                  placeholder={t('Ex.: Menu especial de Natal: 4 pratos por 35 €, de 15 a 24 de dezembro. Reservas pelo telefone.', 'E.g.: Christmas special menu: 4 courses for €35, 15 to 24 December. Bookings by phone.', 'Ej.: Menú especial de Navidad: 4 platos por 35 €, del 15 al 24 de diciembre. Reservas por teléfono.')}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-brand-500"
                  aria-describedby="social-idea-hint"
                />
                <p id="social-idea-hint" className="text-xs text-slate-500 mt-1">{t('Diga o que quer comunicar, como falaria a um cliente.', 'Say what you want to communicate, as you would to a customer.', 'Diga lo que quiere comunicar, como le hablaría a un cliente.')} {idea.length} / {IDEA_MAX} {t('caracteres', 'characters', 'caracteres')}.</p>
              </div>
              <fieldset>
                <legend className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">{t('Tom', 'Tone', 'Tono')}</legend>
                <div className="flex flex-wrap gap-1.5">
                  {TONES.map((x) => (
                    <button key={x.value} type="button" aria-pressed={tone === x.value} onClick={() => setTone(x.value)}
                      className={`px-3 py-1.5 rounded-full text-xs border transition-colors ${tone === x.value ? 'bg-brand-600 border-brand-600 text-white' : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-brand-500'}`}>
                      {x.label}
                    </button>
                  ))}
                </div>
              </fieldset>
              <div className="grid sm:grid-cols-[1fr_auto] gap-3 items-end">
                <div>
                  <label htmlFor="social-lang" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">{t('Língua dos textos', 'Language of the texts', 'Idioma de los textos')}</label>
                  <select id="social-lang" value={language} onChange={(e) => setLanguage(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm">
                    {LANGUAGES.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
                  </select>
                </div>
                <button type="button" onClick={generate} disabled={busy !== null || idea.trim().length < 3 || limitReached}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed">
                  {busy === 'generate' ? <Loader2 size={16} className="animate-spin" aria-hidden /> : null}
                  {t('Gerar textos · 1 geração', 'Generate texts · 1 generation', 'Generar textos · 1 generación')}
                </button>
              </div>
              {busy === 'generate' && (
                <p className="text-sm text-slate-600" role="status">{t('A preparar os textos para as 5 redes… costuma demorar 10 a 20 segundos.', 'Preparing the texts for the 5 networks… it usually takes 10 to 20 seconds.', 'Preparando los textos para las 5 redes… suele tardar de 10 a 20 segundos.')}</p>
              )}
              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 text-red-700 px-4 py-3 text-sm" role="alert">
                  <strong>{error}</strong> {t('Não foi descontada nenhuma geração.', 'No generation was charged.', 'No se ha descontado ninguna generación.')}
                </div>
              )}
            </div>
          )}

          {current && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
              <div className="flex justify-between items-center gap-3">
                <p className="text-sm font-semibold">{t('5 textos prontos. Reveja, edite e copie.', '5 texts ready. Review, edit and copy.', '5 textos listos. Revise, edite y copie.')}</p>
                <button type="button" onClick={() => { setCurrent(null); setError(null); }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"><Plus size={14} aria-hidden /> {t('Nova ideia', 'New idea', 'Nueva idea')}</button>
              </div>
              <div role="tablist" aria-label={t('Redes sociais', 'Social networks', 'Redes sociales')} className="flex gap-1 border-b border-slate-200 dark:border-slate-800 mt-4 overflow-x-auto scrollbar-hide">
                {current.drafts.map((d) => (
                  <button key={d.platform} role="tab" type="button" aria-selected={tab === d.platform} onClick={() => setTab(d.platform)}
                    className={`px-3.5 py-2 text-sm -mb-px border-b-2 whitespace-nowrap ${tab === d.platform ? 'border-brand-600 text-brand-700 font-semibold' : 'border-transparent text-slate-500 hover:text-slate-700'}`}>
                    {d.label}
                  </button>
                ))}
              </div>
              {draft && (
                <div role="tabpanel" className="grid md:grid-cols-[1fr_240px] gap-5 pt-4">
                  <div>
                    <label htmlFor="social-text" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">{t(`Texto do ${draft.label} (pode editar)`, `${draft.label} text (you can edit it)`, `Texto de ${draft.label} (puede editarlo)`)}</label>
                    <textarea id="social-text" rows={10} value={text} onChange={(e) => setTexts((prev) => ({ ...prev, [tab]: e.target.value }))}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" />
                    <p className={`text-xs text-right mt-1 ${over ? 'text-amber-700 font-semibold' : 'text-slate-500'}`} aria-live="polite">
                      {over ? `${draft.label} · ${count} / ${MAX_CHARS[tab]}: ${t('encurte antes de publicar', 'shorten before publishing', 'acorte antes de publicar')}` : `${count} / ${MAX_CHARS[tab]}`}
                    </p>
                    <div className="flex flex-wrap gap-2 mt-3 items-center">
                      <button type="button" onClick={copy} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-600 text-white text-xs font-semibold hover:bg-brand-700"><Copy size={14} aria-hidden /> {t('Copiar texto', 'Copy text', 'Copiar texto')}</button>
                      {images[tab] && (
                        <button type="button" onClick={downloadImage} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-brand-600 text-brand-700 text-xs font-semibold hover:bg-brand-50"><Download size={14} aria-hidden /> {t('Descarregar imagem', 'Download image', 'Descargar imagen')}</button>
                      )}
                      <button type="button" onClick={exportAll} disabled={busy !== null} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-brand-600 text-brand-700 text-xs font-semibold hover:bg-brand-50 disabled:opacity-50">
                        {busy === 'export' ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Download size={14} aria-hidden />} {t('Exportar os 5 posts (ZIP)', 'Export the 5 posts (ZIP)', 'Exportar los 5 posts (ZIP)')}
                      </button>
                      <span className="inline-flex items-center gap-1">
                        <label htmlFor="social-translate" className="sr-only">{t('Traduzir para', 'Translate to', 'Traducir a')}</label>
                        <select id="social-translate" value={translateTo} onChange={(e) => setTranslateTo(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 text-xs">
                          {LANGUAGES.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
                        </select>
                        <button type="button" onClick={translate} disabled={busy !== null || !text.trim()} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold disabled:opacity-50">
                          {busy === 'translate' ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Languages size={14} aria-hidden />} {t('Traduzir', 'Translate', 'Traducir')}
                        </button>
                      </span>
                      <button type="button" onClick={() => { setIdea(current.idea); setTone(current.tone); setLanguage(current.language); setCurrent(null); }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"><RefreshCw size={14} aria-hidden /> {t('Gerar de novo', 'Generate again', 'Generar de nuevo')}</button>
                    </div>
                    {draft.truncated && <p className="text-xs text-amber-700 mt-2"><AlertTriangle size={12} className="inline mr-1" aria-hidden />{t(`O texto passava o limite do ${draft.label} e foi cortado.`, `The text went over the ${draft.label} limit and was cut.`, `El texto superaba el límite de ${draft.label} y se ha cortado.`)}</p>}
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">{t('Imagem', 'Image', 'Imagen')} ({draft.aspectRatio})</p>
                    {!draft.imagePrompt && !images[tab] ? (
                      <p className="text-xs text-slate-500">{t('Post feito a partir de uma avaliação: use a imagem com as estrelas, descarregada quando o criou.', 'Post made from a review: use the image with the stars, downloaded when you created it.', 'Post creado a partir de una reseña: use la imagen con las estrellas, descargada al crearlo.')}</p>
                    ) : images[tab] ? (
                      <img src={images[tab]} alt={imageAlts[tab] || t(`Imagem gerada para o post do ${draft.label}`, `Generated image for the ${draft.label} post`, `Imagen generada para el post de ${draft.label}`)} className={`w-full rounded-xl object-cover ${ASPECT_CLASS[draft.aspectRatio] || ''}`} />
                    ) : (
                      <div className={`w-full rounded-xl border border-dashed border-slate-300 bg-slate-100 dark:bg-slate-800 flex flex-col items-center justify-center text-center gap-3 p-3 text-xs text-slate-500 ${ASPECT_CLASS[draft.aspectRatio] || 'aspect-square'}`}>
                        <span>{t('Imagem por IA para este post', 'AI image for this post', 'Imagen por IA para este post')}</span>
                        <button type="button" onClick={makeImage} disabled={busy !== null || limitReached}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold disabled:opacity-50">
                          {busy === 'image' ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <ImageIcon size={14} aria-hidden />} {t('Gerar imagem · 1 geração', 'Generate image · 1 generation', 'Generar imagen · 1 generación')}
                        </button>
                      </div>
                    )}
                    {(draft.imageDescription || draft.imagePrompt) && <p className="text-[11px] text-slate-500 mt-2 leading-snug"><strong>{t('Descrição da imagem:', 'Image description:', 'Descripción de la imagen:')}</strong> {draft.imageDescription || draft.imagePrompt}</p>}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <aside aria-label={t('Gerações anteriores', 'Previous generations', 'Generaciones anteriores')}>
          <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">{t('Gerações anteriores', 'Previous generations', 'Generaciones anteriores')}</h3>
          {history.length === 0 && <p className="text-xs text-slate-500">{t('Ainda não há gerações.', 'No generations yet.', 'Aún no hay generaciones.')}</p>}
          <ul className="space-y-2">
            {history.map((h) => (
              <li key={h.id}>
                <button type="button" onClick={() => openItem(h)}
                  className={`w-full text-left rounded-xl border px-3 py-2.5 text-xs ${current?.id === h.id ? 'border-brand-500 bg-brand-50' : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-brand-300'}`}>
                  <span className="block text-slate-800 dark:text-slate-200 line-clamp-2">{h.idea}</span>
                  <span className="block text-slate-400 mt-0.5">{formatDay(h.createdAt)} · {TONE_LABEL[h.tone] || h.tone} · {t('5 redes', '5 networks', '5 redes')}</span>
                </button>
              </li>
            ))}
          </ul>
        </aside>
      </div>
      )}
    </div>
  );
};

export default SocialPage;
