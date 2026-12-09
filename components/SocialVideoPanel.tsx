// Social · Vídeo com IA (Veo). Maqueta aprovada pelo Luís a 09/12/2026 (Social-video-veo-maqueta.png).
// ~15 s numa só cena (8 s + extensão de 7 s), 720p, com som ambiente e sem voz; 1 vídeo = 5 gerações;
// Profissional (4 por mês) e Agência (15). O vídeo demora 1–3 minutos: o ecrã pergunta ao servidor
// de 10 em 10 s e a pessoa pode continuar a trabalhar; o vídeo pronto fica também em «Imagens».
import React, { useEffect, useRef, useState } from 'react';
import { useT } from '../utils/i18n';
import { AlertTriangle, Clapperboard, Download, Loader2, RefreshCw } from 'lucide-react';
import { notifyError } from '../utils/notify';
import { downloadBlob } from '../utils/zip';
import { VIDEO_LIMITS, videoFileName, type VideoAspect, type VideoStatus } from '../shared/social-video';

export interface VideoUsage { enabled: boolean; allowed: boolean; cap: number; used: number; remaining: number; cost: number }

interface Job { id: number; status: VideoStatus; step: 1 | 2; done: boolean; failed: boolean; url: string | null; message: string | null }

interface Props {
  api: (path: string, init?: RequestInit) => Promise<any>;
  video: VideoUsage;
  draftsId: number;
  network: string;
  idea: string;
  caption: string;
  language: string;
  /** Gerações que ainda restam no mês (-1 = sem limite). */
  remaining: number;
  onUsageChange: () => void;
  onGoToPlans?: () => void;
}

const SocialVideoPanel: React.FC<Props> = ({ api, video, draftsId, network, idea, caption, language, remaining, onUsageChange, onGoToPlans }) => {
  const t = useT();
  const [aspect, setAspect] = useState<VideoAspect>('9:16');
  const [hint, setHint] = useState('');
  const [job, setJob] = useState<Job | null>(null);
  const [starting, setStarting] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  // As funções do pai mudam a cada desenho (escrever no texto, por exemplo): ficam numa referência
  // para o relógio abaixo não recomeçar do zero e o vídeo não ficar parado enquanto a pessoa escreve.
  const apiRef = useRef(api);
  const onUsageRef = useRef(onUsageChange);
  apiRef.current = api;
  onUsageRef.current = onUsageChange;

  // Ao abrir (outro post, «Imagens» e volta, outro cliente): retoma o vídeo deste post e rede.
  useEffect(() => {
    if (!video.enabled || !video.allowed) return;
    apiRef.current(`/api/social/video?draftsId=${draftsId}&network=${encodeURIComponent(network)}`)
      .then((d: any) => {
        if (!alive.current || !d?.video || d.video.failed) return;
        if (d.video.aspectRatio === '16:9' || d.video.aspectRatio === '9:16') setAspect(d.video.aspectRatio);
        setJob((j) => j ?? d.video);
      })
      .catch(() => { /* sem vídeo anterior: o painel começa vazio */ });
  }, [draftsId, network, video.enabled, video.allowed]);

  // Enquanto o vídeo não está pronto, pergunta ao servidor (que avança as partes no Google).
  useEffect(() => {
    if (!job || job.done || job.failed) return;
    const timer = window.setTimeout(async () => {
      try {
        const next: Job = await apiRef.current(`/api/social/video/${job.id}`);
        if (!alive.current) return;
        setJob(next);
        if (next.failed) onUsageRef.current(); // um vídeo falhado devolve as 5 gerações
      } catch {
        if (alive.current) setJob((j) => (j ? { ...j } : j)); // tenta outra vez na próxima volta
      }
    }, VIDEO_LIMITS.pollSeconds * 1000);
    return () => window.clearTimeout(timer);
  }, [job]);

  if (!video.allowed) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-100 dark:bg-slate-800 p-4 text-xs text-slate-600 dark:text-slate-300">
        <p>{t('O vídeo com IA está nos planos Profissional e Agência.', 'AI video is in the Professional and Agency plans.', 'El vídeo con IA está en los planes Profesional y Agencia.')}</p>
        {onGoToPlans && <button type="button" onClick={onGoToPlans} className="mt-3 inline-flex px-3 py-1.5 rounded-lg bg-brand-600 text-white font-semibold">{t('Ver planos', 'See plans', 'Ver planes')}</button>}
      </div>
    );
  }

  const noVideosLeft = video.cap !== -1 && video.remaining <= 0;
  const noGenerations = remaining !== -1 && remaining < video.cost;
  const blocked = noVideosLeft || noGenerations;

  const start = async () => {
    setStarting(true);
    try {
      const created: Job = await api('/api/social/video', {
        method: 'POST',
        body: JSON.stringify({ draftsId, network, idea, caption, hint, aspectRatio: aspect, language }),
      });
      if (!alive.current) return;
      setJob({ ...created, url: null, message: null });
      onUsageChange();
    } catch (e: any) {
      notifyError(e?.message || t('Não foi possível pedir o vídeo.', 'Could not request the video.', 'No se pudo pedir el vídeo.'));
    } finally {
      if (alive.current) setStarting(false);
    }
  };

  const download = async () => {
    if (!job?.url) return;
    setDownloading(true);
    try {
      const res = await fetch(job.url);
      if (!res.ok) throw new Error(t('O vídeo não está disponível. Abra outra vez esta página.', 'The video is not available. Open this page again.', 'El vídeo no está disponible. Abra otra vez esta página.'));
      downloadBlob(await res.blob(), videoFileName(idea));
    } catch (e: any) {
      notifyError(e?.message || t('Não foi possível descarregar o vídeo.', 'Could not download the video.', 'No se pudo descargar el vídeo.'));
    } finally {
      setDownloading(false);
    }
  };

  const costLabel = t(`${video.cost} gerações`, `${video.cost} generations`, `${video.cost} generaciones`);
  const leftLine = video.cap === -1 ? null : t(
    `Restam ${video.remaining} ${video.remaining === 1 ? 'vídeo' : 'vídeos'} este mês.`,
    `${video.remaining} ${video.remaining === 1 ? 'video' : 'videos'} left this month.`,
    `Quedan ${video.remaining} ${video.remaining === 1 ? 'vídeo' : 'vídeos'} este mes.`,
  );

  // ---- Pronto ----
  if (job?.done) {
    return (
      <div className="space-y-2.5">
        {job.url
          ? /* O vídeo da IA não tem fala (só som ambiente, pedido assim ao Veo): não há legendas a dar. */
            // eslint-disable-next-line jsx-a11y/media-has-caption
            <video src={job.url} controls playsInline className={`block mx-auto rounded-xl bg-black ${aspect === '9:16' ? 'h-[420px] max-h-[70vh] w-auto max-w-full aspect-[9/16]' : 'w-full aspect-video'}`}
              aria-label={t('Vídeo gerado por IA para este post', 'AI-generated video for this post', 'Vídeo generado por IA para este post')} />
          : <p className="text-xs text-slate-500">{t('O vídeo está pronto em «Imagens».', 'The video is ready in «Images».', 'El vídeo está listo en «Imágenes».')}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={download} disabled={!job.url || downloading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-600 text-white text-xs font-semibold disabled:opacity-50">
            {downloading ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Download size={14} aria-hidden />} {t('Descarregar vídeo (MP4)', 'Download video (MP4)', 'Descargar vídeo (MP4)')}
          </button>
          <button type="button" onClick={start} disabled={starting || blocked}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-brand-600 text-brand-700 bg-white text-xs font-semibold disabled:opacity-50">
            {starting ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <RefreshCw size={14} aria-hidden />} {t('Refazer', 'Redo', 'Rehacer')} · {costLabel}
          </button>
        </div>
        <p className="flex gap-1.5 text-[11px] leading-snug rounded-lg bg-amber-50 text-amber-800 px-2.5 py-2">
          <AlertTriangle size={13} className="shrink-0 mt-px" aria-hidden />
          <span>{t('Feito por IA: confirme que não mostra nada errado (pessoas, logótipos, texto). Ao publicar, marque «Conteúdo gerado por IA» na rede.', 'Made by AI: check it shows nothing wrong (people, logos, text). When publishing, tick «AI-generated content» on the network.', 'Hecho por IA: confirme que no muestra nada incorrecto (personas, logotipos, texto). Al publicar, marque «Contenido generado por IA» en la red.')}</span>
        </p>
      </div>
    );
  }

  // ---- A fazer ----
  if (job && !job.failed) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-100 dark:bg-slate-800 p-3.5 text-xs text-slate-600 dark:text-slate-300" role="status" aria-live="polite">
        <p className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5"><Loader2 size={14} className="animate-spin" aria-hidden /> {t('A fazer o vídeo…', 'Making the video…', 'Haciendo el vídeo…')}</p>
        <div className="h-1.5 rounded bg-slate-200 dark:bg-slate-700 overflow-hidden my-2" aria-hidden>
          <i className="block h-full bg-brand-600 transition-all" style={{ width: job.step === 1 ? '35%' : '75%' }} />
        </div>
        <p>{job.step === 1
          ? t('Parte 1 de 2. Demora 1 a 3 minutos.', 'Part 1 of 2. Takes 1 to 3 minutes.', 'Parte 1 de 2. Tarda de 1 a 3 minutos.')
          : t('Parte 1 de 2 pronta.', 'Part 1 of 2 ready.', 'Parte 1 de 2 lista.')}
          {' '}{t('Pode continuar a editar o texto ou sair: o vídeo fica em «Imagens» quando estiver pronto.', 'You can keep editing the text or leave: the video will be in «Images» when ready.', 'Puede seguir editando el texto o salir: el vídeo queda en «Imágenes» cuando esté listo.')}</p>
      </div>
    );
  }

  // ---- Pedir (ou falhou) ----
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-100 dark:bg-slate-800 p-3.5 text-xs text-slate-600 dark:text-slate-300 space-y-2.5">
      {job?.failed && <p className="rounded-lg bg-red-50 text-red-700 px-2.5 py-2" role="alert">{job.message || t('A IA não conseguiu fazer o vídeo. Não gastou gerações.', 'The AI could not make the video. No generations used.', 'La IA no pudo hacer el vídeo. No gastó generaciones.')}</p>}
      <label className="block">
        <span className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">{t('Formato', 'Format', 'Formato')}</span>
        <select value={aspect} onChange={(e) => setAspect(e.target.value as VideoAspect)}
          className="w-full rounded-lg border border-slate-300 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs">
          <option value="9:16">{t('Vertical 9:16 (Reels, TikTok)', 'Vertical 9:16 (Reels, TikTok)', 'Vertical 9:16 (Reels, TikTok)')}</option>
          <option value="16:9">{t('Horizontal 16:9 (Facebook)', 'Horizontal 16:9 (Facebook)', 'Horizontal 16:9 (Facebook)')}</option>
        </select>
      </label>
      <label className="block">
        <span className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">{t('O que deve mostrar? (opcional)', 'What should it show? (optional)', '¿Qué debe mostrar? (opcional)')}</span>
        <input value={hint} onChange={(e) => setHint(e.target.value.slice(0, VIDEO_LIMITS.hintMax))} maxLength={VIDEO_LIMITS.hintMax}
          placeholder={t('Ex.: o pastel a sair do forno, câmara lenta, luz da manhã', 'E.g.: the pastry coming out of the oven, slow motion, morning light', 'Ej.: el pastel saliendo del horno, cámara lenta, luz de la mañana')}
          className="w-full rounded-lg border border-slate-300 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs" />
      </label>
      <button type="button" onClick={start} disabled={starting || blocked}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-600 text-white text-xs font-semibold disabled:opacity-50">
        {starting ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Clapperboard size={14} aria-hidden />} {job?.failed ? t('Tentar outra vez', 'Try again', 'Intentar otra vez') : t('Gerar vídeo', 'Generate video', 'Generar vídeo')} · {costLabel}
      </button>
      <p className="text-[11px]">
        {t('~15 segundos, 720p, com som ambiente (sem voz).', '~15 seconds, 720p, with ambient sound (no voice).', '~15 segundos, 720p, con sonido ambiente (sin voz).')}
        {leftLine ? ` ${leftLine}` : ''}
        {noGenerations && !noVideosLeft ? ` ${t(`Precisa de ${video.cost} gerações livres este mês.`, `You need ${video.cost} free generations this month.`, `Necesita ${video.cost} generaciones libres este mes.`)}` : ''}
      </p>
    </div>
  );
};

export default SocialVideoPanel;
