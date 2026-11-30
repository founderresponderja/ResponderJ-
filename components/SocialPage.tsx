// Módulo Social: textos (e imagens) para LinkedIn, X, Instagram, Facebook e TikTok a partir de uma
// ideia. Maqueta aprovada a 30/11/2026 (Responder-Ja-Social-maqueta.png). Servidor: server/routes/social.ts.
import React, { useCallback, useEffect, useState } from 'react';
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

const TONES: { value: string; label: string }[] = [
  { value: 'professional', label: 'Profissional' },
  { value: 'warm', label: 'Próximo e caloroso' },
  { value: 'humorous', label: 'Divertido' },
  { value: 'urgent', label: 'Urgente' },
  { value: 'inspirational', label: 'Inspirador' },
  { value: 'educational', label: 'Informativo' },
  { value: 'controversial', label: 'Provocador' },
];
const TONE_LABEL = Object.fromEntries(TONES.map((t) => [t.value, t.label]));

const LANGUAGES: { value: string; label: string }[] = [
  { value: 'pt-PT', label: 'Português (Portugal)' },
  { value: 'pt-BR', label: 'Português (Brasil)' },
  { value: 'en', label: 'Inglês' },
  { value: 'es', label: 'Espanhol' },
  { value: 'fr', label: 'Francês' },
  { value: 'de', label: 'Alemão' },
  { value: 'it', label: 'Italiano' },
];

const MAX_CHARS: Record<Platform, number> = { linkedin: 3000, twitter: 280, instagram: 2200, facebook: 5000, tiktok: 2200 };
const ASPECT_CLASS: Record<string, string> = { '1:1': 'aspect-square', '4:3': 'aspect-[4/3]', '16:9': 'aspect-video', '9:16': 'aspect-[9/16] max-h-80 mx-auto' };
const IDEA_MAX = 1000;

const formatDay = (iso: string) => new Date(iso).toLocaleDateString('pt-PT', { day: '2-digit', month: '2-digit' });
const nextMonthStart = (periodStart: string) => {
  const d = new Date(periodStart);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)).toLocaleDateString('pt-PT', { day: 'numeric', month: 'long', timeZone: 'UTC' });
};

const SocialPage: React.FC<{ onGoToPlans?: () => void; establishmentId?: number | null; isAgency?: boolean }> = ({ onGoToPlans, establishmentId = null, isAgency = false }) => {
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
      const err: any = new Error(data?.message || 'Pedido falhou.');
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
      notifyError(e?.message || 'Não foi possível carregar o módulo.');
    }
  }, [api, establishmentId]);

  useEffect(() => { loadMeta(); }, [loadMeta]);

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
      else setError(e?.message || 'Não foi possível gerar agora.');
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
      notifySuccess('Texto copiado.');
    } catch {
      notifyError('Não foi possível copiar. Selecione o texto e copie à mão.');
    }
  };

  const translate = async () => {
    setBusy('translate');
    try {
      const data = await api('/api/social/translate', { method: 'POST', body: JSON.stringify({ text, language: translateTo }) });
      setTexts((t) => ({ ...t, [tab]: data.text }));
      notifySuccess('Texto traduzido.');
    } catch (e: any) {
      notifyError(e?.message || 'Não foi possível traduzir.');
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
    } catch (e: any) { notifyError(e?.message || 'Não foi possível descarregar a imagem.'); }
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
    } catch (e: any) { notifyError(e?.message || 'Não foi possível criar o ZIP.'); } finally { setBusy(null); }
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
      notifyError(e?.message || 'Não foi possível gerar a imagem.');
    } finally {
      setBusy(null);
    }
  };

  const usagePct = usage && usage.limit > 0 ? Math.min(100, Math.round((usage.used / usage.limit) * 100)) : 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Redes sociais</h2>
          <p className="text-sm text-slate-500 mt-1">
            {current
              ? `«${current.idea.length > 60 ? `${current.idea.slice(0, 60)}…` : current.idea}» · ${TONE_LABEL[current.tone] || current.tone}`
              : 'Escreva uma ideia e a IA prepara o post para LinkedIn, X, Instagram, Facebook e TikTok.'}
          </p>
        </div>
        {usage && usage.limit !== -1 && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 min-w-[220px]" aria-live="polite">
            <div className="flex justify-between text-[11px] font-bold uppercase tracking-wide text-slate-500">
              <span>Gerações este mês</span>
              <span className={limitReached ? 'text-amber-700' : ''}>{usage.used} de {usage.limit}</span>
            </div>
            <div className="h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full mt-1.5 overflow-hidden">
              <div className={`h-full ${limitReached ? 'bg-amber-500' : 'bg-brand-500'}`} style={{ width: `${usagePct}%` }} />
            </div>
          </div>
        )}
      </div>

      <div role="tablist" aria-label="Secções" className="flex gap-1 border-b border-slate-200 dark:border-slate-800">
        {([['create', 'Criar posts'], ['images', 'Imagens'], ['profile', 'Perfil e contas']] as const).map(([key, label]) => (
          <button key={key} role="tab" type="button" aria-selected={section === key} onClick={() => setSection(key)}
            className={`px-3.5 py-2 text-sm -mb-px border-b-2 ${section === key ? 'border-brand-600 text-brand-700 font-semibold' : 'border-transparent text-slate-500 hover:text-slate-700'}`}>
            {label}
          </button>
        ))}
      </div>

      {section === 'profile' && isAgency && (
        <div role="radiogroup" aria-label="Que perfil editar" className="inline-flex rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-1 gap-1">
          {([['base', 'Perfil base da Agência'], ['business', 'Este negócio']] as const).map(([key, label]) => {
            const disabled = key === 'business' && establishmentId === null;
            return (
              <button key={key} type="button" role="radio" aria-checked={profileScope === key} disabled={disabled}
                onClick={() => setProfileScope(key)}
                title={disabled ? 'Escolha um negócio no seletor «Negócio»' : undefined}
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
          <p className="font-semibold">Chegou às {usage.limit} gerações do seu plano este mês.</p>
          <p>Volta a ter {usage.limit} a {nextMonthStart(usage.periodStart)}. Os textos já gerados continuam em «Gerações anteriores».</p>
          {onGoToPlans && (
            <button type="button" onClick={onGoToPlans} className="mt-2 px-3 py-1.5 rounded-lg bg-brand-600 text-white text-xs font-semibold hover:bg-brand-700">Ver planos</button>
          )}
        </div>
      )}

      {section === 'create' && (
      <div className="grid lg:grid-cols-[1fr_250px] gap-5">
        <div className="space-y-4">
          {!current && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
              <div>
                <label htmlFor="social-idea" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">A sua ideia</label>
                <textarea
                  id="social-idea" value={idea} maxLength={IDEA_MAX} rows={4}
                  onChange={(e) => setIdea(e.target.value)}
                  placeholder="Ex.: Menu especial de Natal: 4 pratos por 35 €, de 15 a 24 de dezembro. Reservas pelo telefone."
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-brand-500"
                  aria-describedby="social-idea-hint"
                />
                <p id="social-idea-hint" className="text-xs text-slate-500 mt-1">Diga o que quer comunicar, como falaria a um cliente. {idea.length} / {IDEA_MAX} caracteres.</p>
              </div>
              <fieldset>
                <legend className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Tom</legend>
                <div className="flex flex-wrap gap-1.5">
                  {TONES.map((t) => (
                    <button key={t.value} type="button" aria-pressed={tone === t.value} onClick={() => setTone(t.value)}
                      className={`px-3 py-1.5 rounded-full text-xs border transition-colors ${tone === t.value ? 'bg-brand-600 border-brand-600 text-white' : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-brand-500'}`}>
                      {t.label}
                    </button>
                  ))}
                </div>
              </fieldset>
              <div className="grid sm:grid-cols-[1fr_auto] gap-3 items-end">
                <div>
                  <label htmlFor="social-lang" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Língua dos textos</label>
                  <select id="social-lang" value={language} onChange={(e) => setLanguage(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm">
                    {LANGUAGES.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
                  </select>
                </div>
                <button type="button" onClick={generate} disabled={busy !== null || idea.trim().length < 3 || limitReached}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed">
                  {busy === 'generate' ? <Loader2 size={16} className="animate-spin" aria-hidden /> : null}
                  Gerar textos · 1 geração
                </button>
              </div>
              {busy === 'generate' && (
                <p className="text-sm text-slate-600" role="status">A preparar os textos para as 5 redes… costuma demorar 10 a 20 segundos.</p>
              )}
              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 text-red-700 px-4 py-3 text-sm" role="alert">
                  <strong>{error}</strong> Não foi descontada nenhuma geração.
                </div>
              )}
            </div>
          )}

          {current && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
              <div className="flex justify-between items-center gap-3">
                <p className="text-sm font-semibold">5 textos prontos. Reveja, edite e copie.</p>
                <button type="button" onClick={() => { setCurrent(null); setError(null); }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"><Plus size={14} aria-hidden /> Nova ideia</button>
              </div>
              <div role="tablist" aria-label="Redes sociais" className="flex gap-1 border-b border-slate-200 dark:border-slate-800 mt-4 overflow-x-auto scrollbar-hide">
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
                    <label htmlFor="social-text" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Texto do {draft.label} (pode editar)</label>
                    <textarea id="social-text" rows={10} value={text} onChange={(e) => setTexts((t) => ({ ...t, [tab]: e.target.value }))}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" />
                    <p className={`text-xs text-right mt-1 ${over ? 'text-amber-700 font-semibold' : 'text-slate-500'}`} aria-live="polite">
                      {over ? `${draft.label} · ${count} / ${MAX_CHARS[tab]}: encurte antes de publicar` : `${count} / ${MAX_CHARS[tab]}`}
                    </p>
                    <div className="flex flex-wrap gap-2 mt-3 items-center">
                      <button type="button" onClick={copy} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-600 text-white text-xs font-semibold hover:bg-brand-700"><Copy size={14} aria-hidden /> Copiar texto</button>
                      {images[tab] && (
                        <button type="button" onClick={downloadImage} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-brand-600 text-brand-700 text-xs font-semibold hover:bg-brand-50"><Download size={14} aria-hidden /> Descarregar imagem</button>
                      )}
                      <button type="button" onClick={exportAll} disabled={busy !== null} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-brand-600 text-brand-700 text-xs font-semibold hover:bg-brand-50 disabled:opacity-50">
                        {busy === 'export' ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Download size={14} aria-hidden />} Exportar os 5 posts (ZIP)
                      </button>
                      <span className="inline-flex items-center gap-1">
                        <label htmlFor="social-translate" className="sr-only">Traduzir para</label>
                        <select id="social-translate" value={translateTo} onChange={(e) => setTranslateTo(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 text-xs">
                          {LANGUAGES.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
                        </select>
                        <button type="button" onClick={translate} disabled={busy !== null || !text.trim()} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold disabled:opacity-50">
                          {busy === 'translate' ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Languages size={14} aria-hidden />} Traduzir
                        </button>
                      </span>
                      <button type="button" onClick={() => { setIdea(current.idea); setTone(current.tone); setLanguage(current.language); setCurrent(null); }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"><RefreshCw size={14} aria-hidden /> Gerar de novo</button>
                    </div>
                    {draft.truncated && <p className="text-xs text-amber-700 mt-2"><AlertTriangle size={12} className="inline mr-1" aria-hidden />O texto passava o limite do {draft.label} e foi cortado.</p>}
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Imagem ({draft.aspectRatio})</p>
                    {images[tab] ? (
                      <img src={images[tab]} alt={imageAlts[tab] || `Imagem gerada para o post do ${draft.label}`} className={`w-full rounded-xl object-cover ${ASPECT_CLASS[draft.aspectRatio] || ''}`} />
                    ) : (
                      <div className={`w-full rounded-xl border border-dashed border-slate-300 bg-slate-100 dark:bg-slate-800 flex flex-col items-center justify-center text-center gap-3 p-3 text-xs text-slate-500 ${ASPECT_CLASS[draft.aspectRatio] || 'aspect-square'}`}>
                        <span>Imagem por IA para este post</span>
                        <button type="button" onClick={makeImage} disabled={busy !== null || limitReached}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold disabled:opacity-50">
                          {busy === 'image' ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <ImageIcon size={14} aria-hidden />} Gerar imagem · 1 geração
                        </button>
                      </div>
                    )}
                    {(draft.imageDescription || draft.imagePrompt) && <p className="text-[11px] text-slate-500 mt-2 leading-snug"><strong>Descrição da imagem:</strong> {draft.imageDescription || draft.imagePrompt}</p>}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <aside aria-label="Gerações anteriores">
          <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Gerações anteriores</h3>
          {history.length === 0 && <p className="text-xs text-slate-500">Ainda não há gerações.</p>}
          <ul className="space-y-2">
            {history.map((h) => (
              <li key={h.id}>
                <button type="button" onClick={() => openItem(h)}
                  className={`w-full text-left rounded-xl border px-3 py-2.5 text-xs ${current?.id === h.id ? 'border-brand-500 bg-brand-50' : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-brand-300'}`}>
                  <span className="block text-slate-800 dark:text-slate-200 line-clamp-2">{h.idea}</span>
                  <span className="block text-slate-400 mt-0.5">{formatDay(h.createdAt)} · {TONE_LABEL[h.tone] || h.tone} · 5 redes</span>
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
