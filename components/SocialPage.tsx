// Módulo Social: textos (e imagens) para LinkedIn, X, Instagram, Facebook e TikTok a partir de uma
// ideia. Maqueta aprovada a 30/11/2026 (Responder-Ja-Social-maqueta.png). Servidor: server/routes/social.ts.
// Social PR 1 (maqueta aprovada a 07/12/2026): fotos e vídeos enviados, texto a partir do que a IA vê,
// escolha das redes e cada foto/vídeo no formato de cada rede.
// Carrossel do Instagram (maqueta aprovada a 08/12/2026): components/SocialCarouselPanel.tsx.
// Ideias em tendência (maqueta aprovada a 08/12/2026): components/SocialTrendsPanel.tsx.
// Música sugerida (maqueta aprovada a 08/12/2026): components/SocialMusicBox.tsx.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useT, useLang, localeOf } from '../utils/i18n';
import { SOCIAL_OPEN_KEY } from './ReviewToPostModal';
import { CalendarClock, Copy, Download, ImageIcon, Languages, Loader2, RefreshCw, Plus, AlertTriangle } from 'lucide-react';
import { SLOW_AFTER_S, SocialRetryError, WorkingBar, useElapsedSeconds } from './SocialWaiting';
import { useAuth } from '@clerk/clerk-react';
import { buildAuthHeaders } from '../utils/api';
import { notifyError, notifySuccess } from '../utils/notify';
import SocialProfilePanel from './SocialProfilePanel';
import SocialImagesPanel from './SocialImagesPanel';
import SocialCalendarPanel from './SocialCalendarPanel';
import DialogPanel from './ui/DialogPanel';
import { recuperarFoco, setasNoGrupo } from '../utils/teclado';
import { PLATFORM_LABEL, SCHEDULE_PLATFORMS, imageIdFromUrl, lisbonLocalToDate, reminderLate, toLisbonLocal, type SchedulePlatform } from '../shared/social-schedule';
import { abrirCalendarioPedido, esquecerPedido } from '../shared/social-schedule-link';
import { downloadBlob, fetchBytes, makeZip, type ZipEntry } from '../utils/zip';
import { extensionFor, postTextFiles, safeName } from '../shared/social-export';
import { defaultsAfterProfileSave } from '../shared/social-defaults';
import SocialMediaPicker, { type MediaItem } from './SocialMediaPicker';
import SocialMediaPreview from './SocialMediaPreview';
import SocialCropDialog, { type CropView, type Trim } from './SocialCropDialog';
import SocialCarouselPanel from './SocialCarouselPanel';
import SocialVideoPanel, { type VideoUsage } from './SocialVideoPanel';
import { VIDEO_NETWORKS } from '../shared/social-video';
import SocialTrendsPanel from './SocialTrendsPanel';
import SocialMusicBox, { type MusicSuggestion } from './SocialMusicBox';
import { MEDIA_LIMITS, NETWORK_MEDIA, formatDuration, mediaKind, normalizeMediaType, validateMediaFile, validateMediaSet } from '../shared/social-media';
import { prepareVideoForUpload, probeMedia, putToSession } from '../utils/social-media-client';
// As regras dos ficheiros (shared/social-media.ts) escrevem em PT; as mesmas traduções do servidor servem aqui.
import { translateMessage } from '../server/i18n/messages';

type Platform = 'linkedin' | 'twitter' | 'instagram' | 'facebook' | 'tiktok';
interface Draft { platform: Platform; label: string; content: string; imagePrompt: string; imageDescription?: string; aspectRatio: string; truncated: boolean; music?: MusicSuggestion[] }
interface SavedMedia { objectName: string; type: string; name: string }
interface HistoryItem { id: number; idea: string; tone: string; language: string; createdAt: string; drafts: Draft[]; media?: SavedMedia[]; mediaDescription?: string; carouselId?: number | null }
const ALL_PLATFORMS: Platform[] = ['linkedin', 'twitter', 'instagram', 'facebook', 'tiktok'];
const newId = () => Math.random().toString(36).slice(2, 10);
interface Usage { used: number; limit: number; remaining: number; periodStart: string; mediaEnabled?: boolean; carousel?: boolean; video?: VideoUsage; trends?: { limit: number; used: number; remaining: number } }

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
  const lang = useLang();
  const locale = localeOf(lang);
  const tr = (msg: string) => translateMessage(msg, (['pt', 'en', 'es'].includes(lang) ? lang : 'pt') as 'pt' | 'en' | 'es');
  const TONES = tones(t);
  const TONE_LABEL: Record<string, string> = Object.fromEntries(TONES.map((x) => [x.value, x.label]));
  const LANGUAGES = languages(t);
  const formatDay = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: '2-digit', month: '2-digit' });
  // ?social=calendario (link do email do lembrete) abre logo o calendário.
  const [section, setSection] = useState<'create' | 'calendar' | 'images' | 'profile'>(() => (abrirCalendarioPedido() ? 'calendar' : 'create'));
  // Só depois de o ecrã aparecer: enquanto esta página carregava, o React voltava a montar a app, que já não encontrava o pedido e abria «Visão geral».
  useEffect(() => { esquecerPedido(); }, []);
  // Agendar publicação (maqueta aprovada a 21/12/2026).
  const [agendar, setAgendar] = useState<{ platform: SchedulePlatform; when: string } | null>(null);
  const [aAgendar, setAAgendar] = useState(false);
  const [agendaVersao, setAgendaVersao] = useState(0);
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
  // Instagram: «Uma imagem» (como antes) ou «Carrossel».
  const [igMode, setIgMode] = useState<'image' | 'carousel' | 'video'>('image');
  const [busy, setBusy] = useState<'generate' | 'image' | 'translate' | 'export' | null>(null);
  const generateSeconds = useElapsedSeconds(busy === 'generate');
  const imageSeconds = useElapsedSeconds(busy === 'image');
  // «Tentar outra vez» desaparece ao carregar: o foco vai para a mensagem de espera (teclado e leitor de ecrã).
  const retryFocus = useRef(false);
  const generateStatusRef = useRef<HTMLParagraphElement>(null);
  const imageStatusRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!retryFocus.current || (busy !== 'generate' && busy !== 'image')) return;
    retryFocus.current = false;
    (busy === 'generate' ? generateStatusRef.current : imageStatusRef.current)?.focus();
  }, [busy]);
  const [error, setError] = useState<{ message: string; attempts?: number } | null>(null);
  const [imageErrors, setImageErrors] = useState<Record<string, { message: string; attempts?: number }>>({});
  const [translateTo, setTranslateTo] = useState('en');
  // Social PR 1: fotos e vídeos, redes escolhidas, cortes por rede e trecho do vídeo.
  const [media, setMedia] = useState<MediaItem[]>([]);
  const [platformMode, setPlatformMode] = useState<'all' | 'choose'>('all');
  const [chosen, setChosen] = useState<Platform[]>([]);
  const [views, setViews] = useState<Record<string, CropView>>({});
  const [trims, setTrims] = useState<Record<string, Trim>>({});
  const [cropItemId, setCropItemId] = useState<string | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const objectUrls = useRef<string[]>([]);
  useEffect(() => () => { objectUrls.current.forEach((u) => URL.revokeObjectURL(u)); }, []);

  const api = useCallback(async (path: string, init: RequestInit = {}) => {
    const headers = await buildAuthHeaders({ getToken });
    const res = await fetch(path, { ...init, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err: any = new Error(data?.message || t('O pedido falhou.', 'The request failed.', 'La solicitud ha fallado.'));
      err.code = data?.code;
      if (typeof data?.attempts === 'number') err.attempts = data.attempts;
      if (typeof data?.callsLeft === 'number') err.callsLeft = data.callsLeft;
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

  // Só os contadores (tendências): não mexe no tom, na língua nem no histórico (revisor de PR, #133).
  const refreshUsage = useCallback(async () => {
    try { setUsage(await api('/api/social/usage')); } catch { /* os contadores voltam na próxima leitura */ }
  }, [api]);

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
  const notInPlan = usage?.limit === 0; // plano Gratuito (RJ-13.7)

  const patchItem = (id: string, patch: Partial<MediaItem>) => setMedia((list) => list.map((m) => (m.id === id ? { ...m, ...patch } : m)));

  // Abrir uma geração anterior com fotos/vídeos: lê-os do armazenamento com um endereço temporário.
  const loadSavedMedia = async (saved: SavedMedia[]) => {
    const items: MediaItem[] = saved.map((m) => ({
      id: newId(), name: m.name, type: m.type, kind: mediaKind(m.type) || 'photo', size: 0, url: null,
      objectName: m.objectName, status: 'done', progress: 1,
    }));
    setMedia(items);
    setViews({});
    setTrims({});
    for (const it of items) {
      try {
        const { url } = await api(`/api/social/media/url?objectName=${encodeURIComponent(it.objectName || '')}`);
        const probed = await probeMedia(url, it.kind);
        patchItem(it.id, { url, width: probed?.width, height: probed?.height, durationSec: probed?.durationSec });
      } catch {
        patchItem(it.id, { status: 'error', error: t('Já não está disponível (os ficheiros são apagados ao fim de 30 dias).', 'No longer available (files are deleted after 30 days).', 'Ya no está disponible (los archivos se borran a los 30 días).') });
      }
    }
  };

  const openItem = (item: HistoryItem) => {
    setCurrent(item);
    setIgMode(item.carouselId ? 'carousel' : 'image');
    setTexts(Object.fromEntries(item.drafts.map((d) => [d.platform, d.content])));
    setImages({});
    setImageErrors({});
    setError(null);
    if (item.drafts.length && !item.drafts.some((d) => d.platform === tab)) setTab(item.drafts[0].platform);
    if (item.media?.length) {
      const same = item.media.every((m) => media.some((x) => x.objectName === m.objectName));
      if (!same) void loadSavedMedia(item.media);
    } else {
      setMedia([]);
    }
  };

  // ---- Envio de fotos e vídeos -------------------------------------------------------------
  const addFiles = async (files: File[]) => {
    setMediaError(null);
    const kept = media.filter((m) => m.status !== 'error');
    const set = validateMediaSet([...kept, ...files.map((f) => ({ name: f.name, type: normalizeMediaType(f.name, f.type) }))]);
    if (set.ok === false) { setMediaError(tr(set.error)); return; }
    for (const file of files) {
      const isVideo = mediaKind(normalizeMediaType(file.name, file.type)) === 'video';
      // O tamanho de um vídeo só se vê depois da redução a 1080p (um 4K de 600 MB pode ficar abaixo dos 500 MB).
      const first = validateMediaFile({ name: file.name, type: file.type, size: isVideo ? 1 : file.size });
      if (first.ok === false) {
        setMediaError(tr(first.error));
        continue;
      }
      const type = normalizeMediaType(file.name, file.type);
      const kind = mediaKind(type)!;
      const url = URL.createObjectURL(file);
      objectUrls.current.push(url);
      const item: MediaItem = { id: newId(), name: file.name, type, kind, size: file.size, url, status: 'preparing', progress: 0 };
      setMedia((list) => [...list, item]);
      void uploadOne(item, file);
    }
  };

  const uploadOne = async (item: MediaItem, file: File) => {
    try {
      const probed = await probeMedia(file, item.kind);
      patchItem(item.id, { width: probed?.width, height: probed?.height, durationSec: probed?.durationSec });
      if (item.kind === 'video' && probed?.durationSec && probed.durationSec > MEDIA_LIMITS.videoMaxSeconds + 0.5) {
        throw new Error(t(`O vídeo tem ${formatDuration(probed.durationSec)}, mais do que os ${formatDuration(MEDIA_LIMITS.videoMaxSeconds)} permitidos. Corte-o antes de o enviar.`, `The video is ${formatDuration(probed.durationSec)}, more than the ${formatDuration(MEDIA_LIMITS.videoMaxSeconds)} allowed. Trim it before uploading.`, `El vídeo dura ${formatDuration(probed.durationSec)}, más de los ${formatDuration(MEDIA_LIMITS.videoMaxSeconds)} permitidos. Recórtelo antes de enviarlo.`));
      }
      const toSend = item.kind === 'video' && probed ? await prepareVideoForUpload(file, probed, (p) => patchItem(item.id, { progress: p })) : file;
      const check = validateMediaFile({ name: toSend.name, type: toSend.type || item.type, size: toSend.size, durationSec: probed?.durationSec });
      if (check.ok === false) throw new Error(tr(check.error));
      patchItem(item.id, { status: 'uploading', progress: 0, size: toSend.size });
      const session = await api('/api/social/media/upload-url', { method: 'POST', body: JSON.stringify({ name: toSend.name, type: check.value.type, size: toSend.size, durationSec: probed?.durationSec }) });
      await putToSession(session.uploadUrl, toSend, session.type, (p) => patchItem(item.id, { progress: p }));
      patchItem(item.id, { status: 'done', progress: 1, objectName: session.objectName, type: session.type });
    } catch (e: any) {
      patchItem(item.id, { status: 'error', error: e?.message || t('O envio falhou. Retire o ficheiro e tente outra vez.', 'The upload failed. Remove the file and try again.', 'El envío ha fallado. Quite el archivo e inténtelo de nuevo.') });
    }
  };

  const removeMedia = (id: string) => setMedia((list) => list.filter((m) => m.id !== id));
  const uploading = media.some((m) => m.status === 'preparing' || m.status === 'uploading');
  const readyMedia = media.filter((m) => m.status === 'done' && m.objectName);
  const platforms = platformMode === 'all' ? ALL_PLATFORMS : ALL_PLATFORMS.filter((p) => chosen.includes(p));
  const canGenerate = !uploading && platforms.length > 0 && (idea.trim().length >= 3 || readyMedia.length > 0) && !media.some((m) => m.status === 'error');

  const generate = async () => {
    setBusy('generate');
    setError(null);
    try {
      const body = { idea, tone, language, establishmentId, platforms, media: readyMedia.map((m) => ({ objectName: m.objectName, type: m.type, name: m.name })) };
      const data = await api('/api/social/generate', { method: 'POST', body: JSON.stringify(body) });
      const item: HistoryItem = { id: data.id, idea, tone, language, createdAt: data.createdAt, drafts: data.drafts, media: data.media, mediaDescription: data.mediaDescription };
      openItem(item);
      recuperarFoco('social-textos-prontos');
      setHistory((h) => [item, ...h].slice(0, 10));
      await loadMeta();
    } catch (e: any) {
      if (e?.code === 'social_monthly_limit') await loadMeta();
      else setError({ message: e?.message || t('Não foi possível gerar agora.', 'Could not generate right now.', 'No se pudo generar ahora.'), attempts: e?.attempts });
    } finally {
      setBusy(null);
    }
  };

  const draft = current?.drafts.find((d) => d.platform === tab);
  // Carrossel: só a partir de uma ideia (com fotos enviadas, fica para o PR seguinte) e com texto para o Instagram.
  const carouselDraft = current && !current.media?.length && (current.idea || '').trim().length >= 3
    ? current.drafts.find((d) => d.platform === 'instagram' && !!d.imagePrompt) : undefined;
  // Vídeo com IA: Instagram, TikTok e Facebook, a partir de uma ideia, com o bucket ligado.
  const videoReady = !!usage?.video?.enabled && !!current && !current.media?.length && (current.idea || '').trim().length >= 3;
  const videoTab = videoReady && (VIDEO_NETWORKS as readonly string[]).includes(tab);
  const mediaModes = ['image', ...(tab === 'instagram' && carouselDraft ? ['carousel'] : []), ...(videoTab ? ['video'] : [])] as ('image' | 'carousel' | 'video')[];
  const mode = mediaModes.includes(igMode) ? igMode : 'image';
  const text = texts[tab] ?? '';
  const count = text.length;
  const over = count > MAX_CHARS[tab];

  // Valor por omissão do «Dia e hora»: amanhã às 12:00, hora de Portugal continental (o calendário e o lembrete usam essa hora).
  const amanhaMeioDia = () => `${toLisbonLocal(new Date(Date.now() + 86_400_000)).slice(0, 10)}T12:00`;
  const abrirAgendar = () => setAgendar({ platform: tab as SchedulePlatform, when: amanhaMeioDia() });
  const confirmarAgendar = async () => {
    if (!agendar) return;
    const quando = lisbonLocalToDate(agendar.when);
    if (!quando) { notifyError(t('Escolha o dia e a hora.', 'Choose the day and time.', 'Elija el día y la hora.')); return; }
    setAAgendar(true);
    try {
      await api('/api/social/schedule', { method: 'POST', body: JSON.stringify({
        platform: agendar.platform, text: texts[agendar.platform] ?? '', scheduledFor: quando.toISOString(),
        imageId: imageIdFromUrl(images[agendar.platform]), establishmentId,
      }) });
      notifySuccess(t('Publicação agendada. Está no separador «Calendário».', 'Post scheduled. It is in the “Calendar” tab.', 'Publicación programada. Está en la pestaña «Calendario».'));
      setAgendar(null);
      setAgendaVersao((v) => v + 1);
    } catch (e: any) {
      notifyError(e?.message || t('Não foi possível agendar.', 'Could not schedule.', 'No se pudo programar.'));
    } finally {
      setAAgendar(false);
    }
  };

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
    setImageErrors(({ [tab]: _gone, ...rest }) => rest);
    try {
      const data = await api('/api/social/image', { method: 'POST', body: JSON.stringify({ prompt: draft.imagePrompt, aspectRatio: draft.aspectRatio, language, network: draft.label }) });
      setImages((i) => ({ ...i, [tab]: data.imageUrl }));
      setImageAlts((a) => ({ ...a, [tab]: data.altText || '' }));
      await loadMeta();
    } catch (e: any) {
      if (e?.code === 'social_monthly_limit') { await loadMeta(); notifyError(e?.message); }
      // A falha fica no sítio da imagem, com «Tentar outra vez» (antes era um aviso que desaparecia).
      else setImageErrors((m) => ({ ...m, [tab]: { message: e?.message || t('Não foi possível gerar a imagem.', 'Could not generate the image.', 'No se pudo generar la imagen.'), attempts: e?.attempts } }));
    } finally {
      setBusy(null);
    }
  };

  const mediaSummary = (list: SavedMedia[]) => {
    const videos = list.filter((m) => mediaKind(m.type) === 'video').length;
    const photos = list.length - videos;
    return videos ? t('1 vídeo', '1 video', '1 vídeo') : photos === 1 ? t('1 foto', '1 photo', '1 foto') : t(`${photos} fotos`, `${photos} photos`, `${photos} fotos`);
  };

  const cropItem = media.find((m) => m.id === cropItemId) || null;

  const usagePct = usage && usage.limit > 0 ? Math.min(100, Math.round((usage.used / usage.limit) * 100)) : 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">{t('Redes sociais', 'Social media', 'Redes sociales')}</h2>
          <p className="text-sm text-slate-500 mt-1">
            {current
              ? [current.idea ? `«${current.idea.length > 60 ? `${current.idea.slice(0, 60)}…` : current.idea}»` : '', current.media?.length ? mediaSummary(current.media) : '', TONE_LABEL[current.tone] || current.tone].filter(Boolean).join(' · ')
              : t('Envie fotos ou vídeos, ou escreva uma ideia, e a IA prepara o post para cada rede.', 'Upload photos or videos, or write an idea, and the AI prepares the post for each network.', 'Envíe fotos o vídeos, o escriba una idea, y la IA prepara el post para cada red.')}
          </p>
        </div>
        {usage && usage.limit > 0 && (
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
        {([['create', t('Criar posts', 'Create posts', 'Crear posts')], ['calendar', t('Calendário', 'Calendar', 'Calendario')], ['images', t('Imagens', 'Images', 'Imágenes')], ['profile', t('Perfil e contas', 'Profile and accounts', 'Perfil y cuentas')]] as const).map(([key, label]) => (
          <button key={key} id={`social-seccao-${key}`} role="tab" type="button" aria-selected={section === key} aria-controls="social-painel" tabIndex={section === key ? 0 : -1} onKeyDown={setasNoGrupo} onClick={() => setSection(key)}
            className={`px-3.5 py-2 text-sm -mb-px border-b-2 ${section === key ? 'border-brand-600 text-brand-700 dark:text-brand-300 font-semibold' : 'border-transparent text-slate-500 hover:text-slate-700'}`}>
            {label}
          </button>
        ))}
      </div>

      <div role="tabpanel" id="social-painel" aria-labelledby={`social-seccao-${section}`} className="space-y-5">
      {section === 'profile' && isAgency && (
        <div role="radiogroup" aria-label={t('Que perfil editar', 'Which profile to edit', 'Qué perfil editar')} className="inline-flex rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-1 gap-1">
          {([['base', t('Perfil base da Agência', 'Agency base profile', 'Perfil base de la Agencia')], ['business', t('Este negócio', 'This business', 'Este negocio')]] as const).map(([key, label]) => {
            const disabled = key === 'business' && establishmentId === null;
            return (
              <button key={key} type="button" role="radio" aria-checked={profileScope === key} tabIndex={profileScope === key ? 0 : -1} onKeyDown={setasNoGrupo} disabled={disabled}
                onClick={() => setProfileScope(key)}
                title={disabled ? t('Escolha um negócio no seletor «Negócio»', 'Choose a business in the «Business» selector', 'Elija un negocio en el selector «Negocio»') : undefined}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${profileScope === key ? 'bg-brand-600 text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'} disabled:opacity-40 disabled:cursor-not-allowed`}>
                {label}
              </button>
            );
          })}
        </div>
      )}

      {section === 'calendar' && <SocialCalendarPanel api={api} reloadKey={agendaVersao} establishmentId={establishmentId} />}
      {section === 'images' && <SocialImagesPanel api={api} />}

      {section === 'profile' && (
        <SocialProfilePanel key={`${profileScope}-${establishmentId ?? 'none'}`} api={api}
          establishmentId={isAgency && profileScope === 'base' ? null : establishmentId} isAgency={isAgency}
          onSaved={applySavedProfile} />
      )}

      {section === 'create' && limitReached && usage && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 text-amber-900 px-4 py-3 text-sm" role="status">
          {notInPlan ? (<>
            <p className="font-semibold">{t('As redes sociais não estão no plano Gratuito.', 'Social media is not in the Free plan.', 'Las redes sociales no están en el plan Gratis.')}</p>
            <p>{t('Estão disponíveis a partir do plano Essencial.', 'It is available from the Essencial plan.', 'Están disponibles a partir del plan Essencial.')}</p>
          </>) : (<>
            <p className="font-semibold">{t(`Chegou às ${usage.limit} gerações do seu plano este mês.`, `You have reached your plan's ${usage.limit} generations this month.`, `Ha llegado a las ${usage.limit} generaciones de su plan este mes.`)}</p>
            <p>{t(`Volta a ter ${usage.limit} a ${nextMonthStart(usage.periodStart, locale)}. Os textos já gerados continuam em «Gerações anteriores».`, `You get ${usage.limit} again on ${nextMonthStart(usage.periodStart, locale)}. Texts already generated stay in «Previous generations».`, `Vuelve a tener ${usage.limit} el ${nextMonthStart(usage.periodStart, locale)}. Los textos ya generados siguen en «Generaciones anteriores».`)}</p>
          </>)}
          {onGoToPlans && (
            <button type="button" onClick={onGoToPlans} className="mt-2 px-3 py-1.5 rounded-lg bg-brand-600 text-white text-xs font-semibold hover:bg-brand-700">{t('Ver planos', 'See plans', 'Ver planes')}</button>
          )}
        </div>
      )}

      {section === 'create' && (
      <div className="grid lg:grid-cols-[1fr_250px] gap-5">
        <div className="space-y-4 min-w-0">
          {!current && !notInPlan && (
            <SocialTrendsPanel api={api} language={language} establishmentId={establishmentId} remaining={usage?.trends ? usage.trends.remaining : null}
              onUsed={refreshUsage} onGoToPlans={onGoToPlans}
              onUseIdea={(text) => { setIdea(text.slice(0, IDEA_MAX)); requestAnimationFrame(() => document.getElementById('social-idea')?.focus()); }} />
          )}
          {!current && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
              {usage?.mediaEnabled && <SocialMediaPicker items={media} disabled={busy !== null} onAdd={(f) => { void addFiles(f); }} onRemove={removeMedia} />}
              {mediaError && <p className="text-xs text-red-700" role="alert">{mediaError}</p>}
              <div>
                <label htmlFor="social-idea" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {t('A sua ideia', 'Your idea', 'Su idea')}
                  {media.length > 0 && <span className="font-normal text-slate-500"> {t('(opcional quando envia fotos ou vídeos)', '(optional when you upload photos or videos)', '(opcional si envía fotos o vídeos)')}</span>}
                </label>
                <textarea
                  id="social-idea" value={idea} maxLength={IDEA_MAX} rows={4}
                  onChange={(e) => setIdea(e.target.value)}
                  placeholder={t('Ex.: Menu especial de Natal: 4 pratos por 35 €, de 15 a 24 de dezembro. Reservas pelo telefone.', 'E.g.: Christmas special menu: 4 courses for €35, 15 to 24 December. Bookings by phone.', 'Ej.: Menú especial de Navidad: 4 platos por 35 €, del 15 al 24 de diciembre. Reservas por teléfono.')}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-brand-500"
                  aria-describedby="social-idea-hint"
                />
                <p id="social-idea-hint" className="text-xs text-slate-500 mt-1">
                  {media.length > 0
                    ? t('Com fotos ou vídeos, a IA descreve o que vê e junta a sua ideia.', 'With photos or videos, the AI describes what it sees and adds your idea.', 'Con fotos o vídeos, la IA describe lo que ve y añade su idea.')
                    : t('Diga o que quer comunicar, como falaria a um cliente.', 'Say what you want to communicate, as you would to a customer.', 'Diga lo que quiere comunicar, como le hablaría a un cliente.')} {idea.length} / {IDEA_MAX} {t('caracteres', 'characters', 'caracteres')}.
                </p>
              </div>
              <fieldset>
                <legend className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">{t('Para que redes', 'For which networks', 'Para qué redes')}</legend>
                <div className="flex flex-wrap items-center gap-2.5">
                  <div role="radiogroup" aria-label={t('Redes', 'Networks', 'Redes')} className="inline-flex rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-1 gap-1">
                    {([['all', t('Todas as redes', 'All networks', 'Todas las redes')], ['choose', t('Escolher', 'Choose', 'Elegir')]] as const).map(([k, label]) => (
                      <button key={k} type="button" role="radio" aria-checked={platformMode === k} tabIndex={platformMode === k ? 0 : -1} onKeyDown={setasNoGrupo} onClick={() => setPlatformMode(k)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${platformMode === k ? 'bg-brand-600 text-white' : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}>{label}</button>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ALL_PLATFORMS.map((p) => {
                      const on = platforms.includes(p);
                      return (
                        <button key={p} type="button" aria-pressed={on} disabled={platformMode === 'all'}
                          onClick={() => setChosen((c) => (c.includes(p) ? c.filter((x) => x !== p) : [...c, p]))}
                          className={`px-3 py-1.5 rounded-full text-xs border ${on ? 'bg-brand-600 border-brand-600 text-white' : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-brand-500'} disabled:cursor-default`}>
                          {NETWORK_MEDIA[p].label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  {platforms.length === 0
                    ? t('Escolha pelo menos uma rede.', 'Choose at least one network.', 'Elija al menos una red.')
                    : t('Em «Escolher» pode ficar só com uma rede (por exemplo, só o Instagram). O número de gerações é o mesmo: 1.', 'In «Choose» you can keep just one network (e.g. only Instagram). It still uses 1 generation.', 'En «Elegir» puede quedarse con una sola red (por ejemplo, solo Instagram). Sigue siendo 1 generación.')}
                </p>
              </fieldset>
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
                <button type="button" onClick={generate} disabled={busy !== null || !canGenerate || limitReached}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed">
                  {busy === 'generate' ? <Loader2 size={16} className="animate-spin" aria-hidden /> : null}
                  {uploading
                    ? t('A aguardar o envio…', 'Waiting for the upload…', 'Esperando el envío…')
                    : t('Gerar textos · 1 geração', 'Generate texts · 1 generation', 'Generar textos · 1 generación')}
                </button>
              </div>
              {busy === 'generate' && (
                <div className="space-y-1.5">
                  <p ref={generateStatusRef} tabIndex={-1} className="text-sm text-slate-600 outline-none" role="status">
                    {readyMedia.some((m) => m.kind === 'video')
                      ? t('A IA está a ver o vídeo e a preparar os textos…', 'The AI is watching the video and preparing the texts…', 'La IA está viendo el vídeo y preparando los textos…')
                      : t(`A preparar os textos para ${platforms.length === 1 ? 'a rede' : `as ${platforms.length} redes`} (${platforms.map((p) => NETWORK_MEDIA[p].label).join(', ')})…`, `Preparing the texts for ${platforms.length === 1 ? 'the network' : `the ${platforms.length} networks`} (${platforms.map((p) => NETWORK_MEDIA[p].label).join(', ')})…`, `Preparando los textos para ${platforms.length === 1 ? 'la red' : `las ${platforms.length} redes`} (${platforms.map((p) => NETWORK_MEDIA[p].label).join(', ')})…`)}
                  </p>
                  <WorkingBar />
                  <div className="flex justify-between text-xs text-slate-500">
                    <span>{generateSeconds} s</span>
                    <span>{readyMedia.some((m) => m.kind === 'video')
                      ? t('pode demorar até um minuto', 'it can take up to a minute', 'puede tardar hasta un minuto')
                      : t('costuma demorar 10 a 20 s', 'it usually takes 10 to 20 s', 'suele tardar de 10 a 20 s')}</span>
                  </div>
                  {/* Região sempre presente, para o leitor de ecrã anunciar o aviso quando aparece. */}
                  <div role="status">
                    {generateSeconds >= SLOW_AFTER_S && (
                      <p className="rounded-xl border border-amber-200 bg-amber-50 text-amber-800 px-3 py-2 text-xs">
                        {t('Está a demorar mais do que o costume. Pode continuar a editar a ideia; quando terminar, o resultado fica também em «Gerações anteriores».', 'This is taking longer than usual. You can keep editing the idea; when it finishes, the result is also saved in «Previous generations».', 'Está tardando más de lo habitual. Puede seguir editando la idea; cuando termine, el resultado también queda en «Generaciones anteriores».')}
                      </p>
                    )}
                  </div>
                </div>
              )}
              {error && (
                <SocialRetryError message={error.message} attempts={error.attempts} onRetry={() => { retryFocus.current = true; void generate(); }} disabled={busy !== null || !canGenerate || limitReached} />
              )}
              {error && media.length > 0 && <p className="text-xs text-slate-500">{t('Os ficheiros enviados continuam aqui.', 'Your uploaded files are still here.', 'Los archivos enviados siguen aquí.')}</p>}
            </div>
          )}

          {current && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
              <div className="flex justify-between items-center gap-3">
                <p id="social-textos-prontos" tabIndex={-1} className="text-sm font-semibold outline-none">
                  {current.drafts.length === 1
                    ? t('1 texto pronto. Reveja, edite e copie.', '1 text ready. Review, edit and copy.', '1 texto listo. Revise, edite y copie.')
                    : t(`${current.drafts.length} textos prontos. Reveja, edite e copie.`, `${current.drafts.length} texts ready. Review, edit and copy.`, `${current.drafts.length} textos listos. Revise, edite y copie.`)}
                </p>
                <button type="button" onClick={() => { setCurrent(null); setError(null); setImageErrors({}); setMedia([]); setIdea(''); setViews({}); setTrims({}); recuperarFoco('social-idea'); }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"><Plus size={14} aria-hidden /> {t('Nova ideia', 'New idea', 'Nueva idea')}</button>
              </div>
              <div role="tablist" aria-label={t('Redes sociais', 'Social networks', 'Redes sociales')} className="flex gap-1 border-b border-slate-200 dark:border-slate-800 mt-4 overflow-x-auto scrollbar-hide">
                {current.drafts.map((d) => (
                  <button key={d.platform} id={`social-rede-${d.platform}`} role="tab" type="button" aria-selected={tab === d.platform} aria-controls="social-rede-painel" tabIndex={tab === d.platform ? 0 : -1} onKeyDown={setasNoGrupo} onClick={() => setTab(d.platform)}
                    className={`px-3.5 py-2 text-sm -mb-px border-b-2 whitespace-nowrap ${tab === d.platform ? 'border-brand-600 text-brand-700 dark:text-brand-300 font-semibold' : 'border-transparent text-slate-500 hover:text-slate-700'}`}>
                    {d.label}
                  </button>
                ))}
              </div>
              {draft && (
                <div role="tabpanel" id="social-rede-painel" aria-labelledby={`social-rede-${tab}`} className={`grid gap-5 pt-4 ${mode !== 'image' ? 'md:grid-cols-[1fr_300px]' : 'md:grid-cols-[1fr_240px]'}`}>
                  <div>
                    <label htmlFor="social-text" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">{t(`Texto do ${draft.label} (pode editar)`, `${draft.label} text (you can edit it)`, `Texto de ${draft.label} (puede editarlo)`)}</label>
                    <textarea id="social-text" rows={10} value={text} onChange={(e) => setTexts((prev) => ({ ...prev, [tab]: e.target.value }))}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" />
                    <p className={`text-xs text-right mt-1 ${over ? 'text-amber-700 font-semibold' : 'text-slate-500'}`}>
                      {over ? `${draft.label} · ${count} / ${MAX_CHARS[tab]}: ${t('encurte antes de publicar', 'shorten before publishing', 'acorte antes de publicar')}` : `${count} / ${MAX_CHARS[tab]}`}
                    </p>
                    {/* O leitor de ecrã só ouve o aviso quando o texto passa do limite (antes lia o contador a cada tecla). */}
                    <p role="status" className="sr-only">{over ? t(`Passa o limite de ${MAX_CHARS[tab]} caracteres do ${draft.label}.`, `Over the ${MAX_CHARS[tab]}-character limit of ${draft.label}.`, `Supera el límite de ${MAX_CHARS[tab]} caracteres de ${draft.label}.`) : ''}</p>
                    <div className="flex flex-wrap gap-2 mt-3 items-center">
                      <button type="button" onClick={copy} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-600 text-white text-xs font-semibold hover:bg-brand-700"><Copy size={14} aria-hidden /> {t('Copiar texto', 'Copy text', 'Copiar texto')}</button>
                      {(SCHEDULE_PLATFORMS as readonly string[]).includes(tab) && (
                        <button type="button" onClick={abrirAgendar} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-brand-600 text-brand-700 dark:text-brand-300 text-xs font-semibold hover:bg-brand-50 dark:hover:bg-brand-900/30"><CalendarClock size={14} aria-hidden /> {t('Agendar', 'Schedule', 'Programar')}</button>
                      )}
                      {images[tab] && (
                        <button type="button" onClick={downloadImage} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-brand-600 text-brand-700 dark:text-brand-300 text-xs font-semibold hover:bg-brand-50 dark:hover:bg-brand-900/30"><Download size={14} aria-hidden /> {t('Descarregar imagem', 'Download image', 'Descargar imagen')}</button>
                      )}
                      <button type="button" onClick={exportAll} disabled={busy !== null} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-brand-600 text-brand-700 dark:text-brand-300 text-xs font-semibold hover:bg-brand-50 dark:hover:bg-brand-900/30 disabled:opacity-50">
                        {busy === 'export' ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Download size={14} aria-hidden />} {current.drafts.length === 1
                          ? t('Exportar o post (ZIP)', 'Export the post (ZIP)', 'Exportar el post (ZIP)')
                          : t(`Exportar os ${current.drafts.length} posts (ZIP)`, `Export the ${current.drafts.length} posts (ZIP)`, `Exportar los ${current.drafts.length} posts (ZIP)`)}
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
                      <button type="button" onClick={() => { setIdea(current.idea); setTone(current.tone); setLanguage(current.language); setCurrent(null); recuperarFoco('social-idea'); }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"><RefreshCw size={14} aria-hidden /> {t('Gerar de novo', 'Generate again', 'Generar de nuevo')}</button>
                    </div>
                    {draft.truncated && <p className="text-xs text-amber-700 mt-2"><AlertTriangle size={12} className="inline mr-1" aria-hidden />{t(`O texto passava o limite do ${draft.label} e foi cortado.`, `The text went over the ${draft.label} limit and was cut.`, `El texto superaba el límite de ${draft.label} y se ha cortado.`)}</p>}
                    {/* Música sugerida (maqueta aprovada a 08/12/2026): Instagram, TikTok e Facebook. */}
                    {draft.music?.length ? <SocialMusicBox platform={draft.platform} label={draft.label} items={draft.music} /> : null}
                    {current.mediaDescription && (
                      <p className="mt-3 rounded-xl border border-brand-100 bg-brand-50 text-brand-700 px-3 py-2.5 text-xs leading-relaxed">
                        <strong>{t('O que a IA viu:', 'What the AI saw:', 'Lo que vio la IA:')}</strong> {current.mediaDescription} {t('O texto usa estes detalhes e a sua ideia.', 'The text uses these details and your idea.', 'El texto usa estos detalles y su idea.')}
                      </p>
                    )}
                  </div>
                  {media.length > 0 ? (
                    <SocialMediaPreview items={media.filter((m) => m.status === 'done')} platform={tab} views={views} trims={trims}
                      baseName={safeName(current.idea || media[0].name, 30)} onAdjust={setCropItemId} />
                  ) : (
                  <div>
                    {mediaModes.length > 1 && (
                      <div role="radiogroup" aria-label={t(`Imagem ou vídeo do ${draft.label}`, `${draft.label} image or video`, `Imagen o vídeo de ${draft.label}`)}
                        className="flex rounded-lg border border-slate-300 dark:border-slate-700 overflow-hidden mb-2.5 text-xs font-semibold">
                        {mediaModes.map((m) => (
                          <button key={m} type="button" role="radio" aria-checked={mode === m} tabIndex={mode === m ? 0 : -1} onKeyDown={setasNoGrupo} onClick={() => setIgMode(m)}
                            className={`flex-1 py-1.5 ${mode === m ? 'bg-brand-600 text-white' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'}`}>
                            {m === 'image' ? t('Imagem', 'Image', 'Imagen') : m === 'carousel' ? t('Carrossel', 'Carousel', 'Carrusel') : t('Vídeo', 'Video', 'Vídeo')}
                          </button>
                        ))}
                      </div>
                    )}
                    {carouselDraft && (
                      <div className={tab === 'instagram' && mode === 'carousel' ? '' : 'hidden'}>
                        <SocialCarouselPanel api={api} allowed={!!usage?.carousel} draftsId={current.id} idea={current.idea} language={current.language}
                          caption={texts.instagram ?? carouselDraft.content} onCaption={(v) => setTexts((prev) => ({ ...prev, instagram: v }))}
                          carouselId={current.carouselId ?? null}
                          onCreated={(did, cid) => { setCurrent((c) => (c && c.id === did ? { ...c, carouselId: cid } : c)); setHistory((h) => h.map((x) => (x.id === did ? { ...x, carouselId: cid } : x))); }}
                          remaining={usage?.remaining ?? 0} limitReached={limitReached} onUsageChange={loadMeta} onGoToPlans={onGoToPlans} />
                      </div>
                    )}
                    {videoReady && current && usage?.video && VIDEO_NETWORKS.map((net) => {
                      const d = current.drafts.find((x) => x.platform === net);
                      return d ? (
                        <div key={`${current.id}-${net}`} className={tab === net && mode === 'video' ? '' : 'hidden'}>
                          <SocialVideoPanel api={api} video={usage.video!} draftsId={current.id} network={net} idea={current.idea || ''}
                            caption={texts[net] ?? d.content} language={current.language} remaining={usage.remaining}
                            onUsageChange={loadMeta} onGoToPlans={onGoToPlans} />
                        </div>
                      ) : null;
                    })}
                    <div className={mode !== 'image' ? 'hidden' : ''}>
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">{t('Imagem', 'Image', 'Imagen')} ({draft.aspectRatio})</p>
                    {!draft.imagePrompt && !images[tab] ? (
                      <p className="text-xs text-slate-500">{t('Post feito a partir de uma avaliação: use a imagem com as estrelas, descarregada quando o criou.', 'Post made from a review: use the image with the stars, downloaded when you created it.', 'Post creado a partir de una reseña: use la imagen con las estrellas, descargada al crearlo.')}</p>
                    ) : images[tab] ? (
                      <img src={images[tab]} alt={imageAlts[tab] || t(`Imagem gerada para o post do ${draft.label}`, `Generated image for the ${draft.label} post`, `Imagen generada para el post de ${draft.label}`)} className={`w-full rounded-xl object-cover ${ASPECT_CLASS[draft.aspectRatio] || ''}`} />
                    ) : busy === 'image' ? (
                      <div ref={imageStatusRef} tabIndex={-1} className={`w-full rounded-xl border border-dashed border-slate-300 bg-slate-100 dark:bg-slate-800 flex flex-col items-center justify-center text-center gap-1 p-3 text-xs text-slate-600 outline-none ${ASPECT_CLASS[draft.aspectRatio] || 'aspect-square'}`}>
                        {/* Só a frase é anunciada; os segundos mudam a cada segundo e não são lidos. */}
                        <span role="status">{t('A criar a imagem…', 'Creating the image…', 'Creando la imagen…')}</span>
                        <strong className="text-xl text-slate-900 dark:text-white">{imageSeconds} s</strong>
                        <span>{t('pode demorar até 1 minuto', 'it can take up to 1 minute', 'puede tardar hasta 1 minuto')}</span>
                        <div className="w-2/3 mt-2"><WorkingBar /></div>
                      </div>
                    ) : imageErrors[tab] ? (
                      <SocialRetryError message={imageErrors[tab].message} attempts={imageErrors[tab].attempts} onRetry={() => { retryFocus.current = true; void makeImage(); }} disabled={busy !== null || limitReached} />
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
          )}
        </div>

        <aside aria-label={t('Gerações anteriores', 'Previous generations', 'Generaciones anteriores')}>
          <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">{t('Gerações anteriores', 'Previous generations', 'Generaciones anteriores')}</h3>
          {history.length === 0 && <p className="text-xs text-slate-500">{t('Ainda não há gerações.', 'No generations yet.', 'Aún no hay generaciones.')}</p>}
          <ul className="space-y-2">
            {history.map((h) => (
              <li key={h.id}>
                <button type="button" onClick={() => openItem(h)} aria-current={current?.id === h.id ? 'true' : undefined}
                  className={`w-full text-left rounded-xl border px-3 py-2.5 text-xs ${current?.id === h.id ? 'border-brand-500 bg-brand-50 dark:bg-brand-900/30' : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-brand-300'}`}>
                  <span className="block text-slate-800 dark:text-slate-200 line-clamp-2">{h.media?.length ? '📷 ' : ''}{h.idea || h.media?.[0]?.name}</span>
                  <span className="block text-slate-500 dark:text-slate-400 mt-0.5">
                    {formatDay(h.createdAt)} · {TONE_LABEL[h.tone] || h.tone} · {h.drafts.length === 1 ? t('1 rede', '1 network', '1 red') : t(`${h.drafts.length} redes`, `${h.drafts.length} networks`, `${h.drafts.length} redes`)}
                    {h.media?.length ? ` · ${mediaSummary(h.media)}` : ''}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </aside>
      </div>
      )}
      </div>
      {cropItem && current && (
        <SocialCropDialog item={cropItem} platforms={current.drafts.map((d) => d.platform) as Platform[]} initialPlatform={tab}
          views={views} trim={trims[cropItem.id] ?? null}
          onSave={(v, trim) => {
            setViews(v);
            setTrims((all) => { const n = { ...all }; if (trim) n[cropItem.id] = trim; else delete n[cropItem.id]; return n; });
            setCropItemId(null);
          }}
          onClose={() => setCropItemId(null)} />
      )}
      {agendar && (() => { const q = lisbonLocalToDate(agendar.when); const tarde = q ? reminderLate(q) : null; return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="presentation">
          <DialogPanel labelledBy="agendar-titulo" onClose={() => !aAgendar && setAgendar(null)}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 p-6 shadow-2xl border border-slate-200 dark:border-slate-800">
            <h3 id="agendar-titulo" className="text-lg font-bold mb-3">{t('Agendar publicação', 'Schedule post', 'Programar publicación')}</h3>
            <p className="rounded-lg border border-brand-200 dark:border-brand-800 bg-brand-50 dark:bg-brand-900/30 text-brand-800 dark:text-brand-200 text-xs px-3 py-2 mb-4">
              {t('Por agora o Responder Já envia-lhe um lembrete (email e notificação na app) na manhã desse dia; a publicação automática chega quando a Meta e a Google aprovarem a ligação.', 'For now Responder Já sends you a reminder (email and app notification) on the morning of that day; automatic posting will come once Meta and Google approve the connection.', 'Por ahora Responder Já le envía un recordatorio (email y notificación en la app) la mañana de ese día; la publicación automática llegará cuando Meta y Google aprueben la conexión.')}
            </p>
            <label htmlFor="agendar-rede" className="block text-sm text-slate-700 dark:text-slate-300 mb-1">{t('Rede', 'Network', 'Red')}</label>
            <select id="agendar-rede" value={agendar.platform} onChange={(e) => setAgendar({ ...agendar, platform: e.target.value as SchedulePlatform })}
              className="w-full mb-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm">
              {(current?.drafts || []).map((d) => d.platform).filter((p) => (SCHEDULE_PLATFORMS as readonly string[]).includes(p)).map((p) => (
                <option key={p} value={p}>{PLATFORM_LABEL[p as SchedulePlatform]}</option>
              ))}
            </select>
            <label htmlFor="agendar-quando" className="block text-sm text-slate-700 dark:text-slate-300 mb-1">{t('Dia e hora (hora de Portugal continental)', 'Day and time (mainland Portugal time)', 'Día y hora (hora de Portugal continental)')}</label>
            <input id="agendar-quando" type="datetime-local" value={agendar.when} onChange={(e) => setAgendar({ ...agendar, when: e.target.value })}
              aria-describedby={tarde ? 'agendar-tarde' : undefined}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm" />
            {/* O lembrete sai às 3h–4h da manhã (agendamento diário): para hoje já não sai; antes das 4h chega tarde. */}
            <div role="status">
            {tarde && (
              <p id="agendar-tarde" className="text-xs text-amber-800 dark:text-amber-300 mt-1.5">
                {tarde === 'today'
                  ? t('Para hoje já não sai lembrete: fica só no calendário.', 'No reminder will be sent for today: it will only be in the calendar.', 'Para hoy ya no se envía recordatorio: queda solo en el calendario.')
                  : t('O lembrete sai por volta das 3h da manhã: para esta hora chega depois.', 'The reminder goes out at about 3 a.m.: for this time it will arrive late.', 'El recordatorio sale sobre las 3 de la madrugada: para esta hora llegará tarde.')}
              </p>
            )}
            </div>
            <div className="flex justify-end gap-2 mt-5">
              <button type="button" onClick={() => setAgendar(null)} disabled={aAgendar} className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm">{t('Cancelar', 'Cancel', 'Cancelar')}</button>
              <button type="button" onClick={confirmarAgendar} disabled={aAgendar} aria-busy={aAgendar}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold disabled:opacity-60">
                {aAgendar && <Loader2 size={14} className="animate-spin" aria-hidden />} {t('Agendar', 'Schedule', 'Programar')}
              </button>
            </div>
          </DialogPanel>
        </div>
      ); })()}
    </div>
  );
};

export default SocialPage;
