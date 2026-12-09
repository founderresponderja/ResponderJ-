// Separador «Imagens» do módulo Social: biblioteca das imagens geradas, com texto alternativo,
// descarregar uma ou várias (ZIP) e o histórico de textos em CSV.
// Maqueta aprovada a 30/11/2026 (Responder-Ja-Social-exportar-imagens-maqueta.png).
import React, { useCallback, useEffect, useState } from 'react';
import { useT, useLang, localeOf } from '../utils/i18n';
import { Copy, Download, Loader2 } from 'lucide-react';
import { notifyError, notifySuccess } from '../utils/notify';
import { downloadBlob, fetchBytes, makeZip } from '../utils/zip';
import { extensionFor, historyCsv, safeName, type ExportHistoryItem } from '../shared/social-export';
import { videoFileName } from '../shared/social-video';

interface LibraryVideo { id: number; url: string | null; aspectRatio: string; network: string | null; idea: string; createdAt: string }
interface LibraryImage { id: number; url: string; mime: string; altText: string | null; aspectRatio: string | null; network: string | null; createdAt: string }

const ASPECT_CLASS: Record<string, string> = { '1:1': 'aspect-square', '4:3': 'aspect-[4/3]', '16:9': 'aspect-video', '9:16': 'aspect-[9/16]' };
const fileFor = (img: LibraryImage) => `${safeName(img.network || 'imagem', 12)}-${img.createdAt.slice(0, 10)}-${img.id}.${extensionFor(img.mime)}`;

const btn = 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-brand-600 text-brand-700 dark:text-brand-300 bg-white dark:bg-slate-900 text-xs font-semibold hover:bg-brand-50 disabled:opacity-50';

export default function SocialImagesPanel({ api }: { api: (path: string, init?: RequestInit) => Promise<any> }) {
  const t = useT();
  const locale = localeOf(useLang());
  const day = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: '2-digit', month: '2-digit' });
  const [images, setImages] = useState<LibraryImage[] | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState<null | 'zip' | 'csv' | number | string>(null);
  // Vídeos com IA (Veo): ficam no bucket 30 dias; a lista vem à parte e falha em silêncio.
  const [videos, setVideos] = useState<LibraryVideo[]>([]);

  const load = useCallback(async () => {
    try {
      const data = await api('/api/social/images?limit=120');
      setImages(data.images || []);
    } catch (e: any) {
      setImages([]);
      notifyError(e?.message || t('Não foi possível carregar as imagens.', 'Could not load the images.', 'No se pudieron cargar las imágenes.'));
    }
  }, [api]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    api('/api/social/videos').then((d) => setVideos((d?.videos || []).filter((v: LibraryVideo) => !!v.url))).catch((e: any) => {
      setVideos([]);
      notifyError(e?.message || t('Não foi possível carregar os vídeos.', 'Could not load the videos.', 'No se pudieron cargar los vídeos.'));
    });
  }, [api]);

  const downloadVideo = async (v: LibraryVideo) => {
    if (!v.url) return;
    setBusy(`v${v.id}`);
    try {
      const res = await fetch(v.url);
      if (!res.ok) throw new Error(t('O vídeo não está disponível. Abra outra vez esta página.', 'The video is not available. Open this page again.', 'El vídeo no está disponible. Abra otra vez esta página.'));
      downloadBlob(await res.blob(), videoFileName(v.idea));
    } catch (e: any) {
      notifyError(e?.message || t('Não foi possível descarregar o vídeo.', 'Could not download the video.', 'No se pudo descargar el vídeo.'));
    } finally {
      setBusy(null);
    }
  };

  const toggle = (id: number) => setSelected((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  const downloadOne = async (img: LibraryImage) => {
    setBusy(img.id);
    try {
      const { bytes, mime } = await fetchBytes(img.url);
      downloadBlob(new Blob([bytes], { type: mime }), fileFor(img));
    } catch (e: any) { notifyError(e?.message || t('Não foi possível descarregar.', 'Could not download.', 'No se pudo descargar.')); } finally { setBusy(null); }
  };

  const copyAlt = async (img: LibraryImage) => {
    try { await navigator.clipboard.writeText(img.altText || ''); notifySuccess(t('Texto alternativo copiado.', 'Alt text copied.', 'Texto alternativo copiado.')); }
    catch { notifyError(t('Não foi possível copiar.', 'Could not copy.', 'No se pudo copiar.')); }
  };

  const downloadZip = async () => {
    const chosen = (images || []).filter((i) => selected.has(i.id));
    if (!chosen.length) return;
    setBusy('zip');
    try {
      const entries = [];
      for (const img of chosen) {
        const { bytes } = await fetchBytes(img.url);
        entries.push({ name: fileFor(img), bytes });
        if (img.altText) entries.push({ name: fileFor(img).replace(/\.[^.]+$/, '-texto-alternativo.txt'), text: img.altText });
      }
      downloadBlob(makeZip(entries), `responder-ja-imagens-${new Date().toISOString().slice(0, 10)}.zip`);
    } catch (e: any) { notifyError(e?.message || t('Não foi possível criar o ZIP.', 'Could not create the ZIP.', 'No se pudo crear el ZIP.')); } finally { setBusy(null); }
  };

  const downloadCsv = async () => {
    setBusy('csv');
    try {
      const history: ExportHistoryItem[] = await api('/api/social/history?limit=50');
      const blob = new Blob([historyCsv(history)], { type: 'text/csv;charset=utf-8' });
      downloadBlob(blob, `responder-ja-textos-${new Date().toISOString().slice(0, 10)}.csv`);
    } catch (e: any) { notifyError(e?.message || t('Não foi possível criar o CSV.', 'Could not create the CSV.', 'No se pudo crear el CSV.')); } finally { setBusy(null); }
  };

  return (
    <section aria-label={t('Imagens', 'Images', 'Imágenes')} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-500">
          {images ? `${images.length} ${images.length === 1 ? t('imagem', 'image', 'imagen') : t('imagens', 'images', 'imágenes')}` : t('A carregar…', 'Loading…', 'Cargando…')} · {t('guardadas durante 12 meses · só as vê quem as gerou', 'kept for 12 months · only visible to whoever generated them', 'guardadas durante 12 meses · solo las ve quien las generó')}
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btn} onClick={downloadZip} disabled={!selected.size || busy !== null}>
            {busy === 'zip' ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Download size={14} aria-hidden />}
            {t('Descarregar selecionadas (ZIP)', 'Download selected (ZIP)', 'Descargar seleccionadas (ZIP)')}{selected.size ? ` · ${selected.size}` : ''}
          </button>
          <button type="button" className={btn} onClick={downloadCsv} disabled={busy !== null}>
            {busy === 'csv' ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Download size={14} aria-hidden />}
            {t('Histórico de textos (CSV)', 'Text history (CSV)', 'Historial de textos (CSV)')}
          </button>
        </div>
      </div>

      {images && images.length === 0 && (
        <p className="text-sm text-slate-500">{t('Ainda não há imagens. Gere uma em «Criar posts».', 'No images yet. Generate one in «Create posts».', 'Aún no hay imágenes. Genere una en «Crear posts».')}</p>
      )}

      <ul className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {(images || []).map((img) => (
          <li key={img.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5">
            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 mb-2">
              <input type="checkbox" checked={selected.has(img.id)} onChange={() => toggle(img.id)} className="h-4 w-4" />
              {t('Selecionar', 'Select', 'Seleccionar')}
            </label>
            <img src={img.url} alt={img.altText || t('Imagem gerada', 'Generated image', 'Imagen generada')} loading="lazy"
              className={`w-full rounded-lg object-cover bg-slate-100 ${ASPECT_CLASS[img.aspectRatio || ''] || 'aspect-square'}`} />
            <p className="text-xs text-slate-500 my-2 min-h-[2rem]"><span className="font-semibold">{t('Texto alternativo:', 'Alt text:', 'Texto alternativo:')}</span> {img.altText || '—'}</p>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" className={btn} onClick={() => downloadOne(img)} disabled={busy !== null}
                aria-label={t(`Descarregar a imagem de ${day(img.createdAt)}`, `Download the image from ${day(img.createdAt)}`, `Descargar la imagen del ${day(img.createdAt)}`)}>
                {busy === img.id ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Download size={14} aria-hidden />} {t('Descarregar', 'Download', 'Descargar')}
              </button>
              <button type="button" className={btn} onClick={() => copyAlt(img)} disabled={!img.altText}>
                <Copy size={14} aria-hidden /> {t('Copiar texto alt.', 'Copy alt text', 'Copiar texto alt.')}
              </button>
            </div>
            <p className="text-[11px] text-slate-500 mt-1.5">{[img.network, img.aspectRatio, day(img.createdAt)].filter(Boolean).join(' · ')}</p>
          </li>
        ))}
      </ul>

      {videos.length > 0 && (
        <>
          <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200 pt-2">{t('Vídeos com IA', 'AI videos', 'Vídeos con IA')} <span className="font-normal text-xs text-slate-500">· {t('guardados durante 30 dias', 'kept for 30 days', 'guardados durante 30 días')}</span></h3>
          <ul className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            {videos.map((v) => (
              <li key={v.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5">
                {/* Vídeo da IA sem fala (só som ambiente): não há legendas a dar. */}
                {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
                <video src={v.url || undefined} controls playsInline preload="metadata"
                  aria-label={t(`Vídeo gerado por IA: ${v.idea}`, `AI-generated video: ${v.idea}`, `Vídeo generado por IA: ${v.idea}`)}
                  className={`w-full rounded-lg bg-black ${v.aspectRatio === '16:9' ? 'aspect-video' : 'aspect-[9/16]'}`} />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  <button type="button" className={btn} onClick={() => downloadVideo(v)} disabled={busy !== null}
                    aria-label={t(`Descarregar o vídeo de ${day(v.createdAt)}`, `Download the video from ${day(v.createdAt)}`, `Descargar el vídeo del ${day(v.createdAt)}`)}>
                    {busy === `v${v.id}` ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Download size={14} aria-hidden />} {t('Descarregar (MP4)', 'Download (MP4)', 'Descargar (MP4)')}
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 mt-1.5">{[v.network, v.aspectRatio, day(v.createdAt)].filter(Boolean).join(' · ')}</p>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
