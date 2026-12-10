// Redes sociais · zona de envio de fotos e vídeos (Social PR 1, maqueta aprovada a 07/12/2026).
import React, { useRef, useState } from 'react';
import { Camera, Film, Loader2, Upload, X } from 'lucide-react';
import { useT } from '../utils/i18n';
import { MEDIA_LIMITS, formatDuration, mediaInputAccept, type MediaKind } from '../shared/social-media';

export interface MediaItem {
  id: string;
  name: string;
  type: string;
  kind: MediaKind;
  size: number;
  /** Endereço para mostrar e cortar: objeto local (blob:) ou endereço assinado do armazenamento. */
  url: string | null;
  width?: number;
  height?: number;
  durationSec?: number;
  objectName?: string;
  status: 'preparing' | 'uploading' | 'done' | 'error';
  progress: number;
  error?: string;
}

const MB = 1024 * 1024;
const sizeLabel = (bytes: number) => (bytes >= MB ? `${(bytes / MB).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

const SocialMediaPicker: React.FC<{
  items: MediaItem[];
  disabled?: boolean;
  onAdd: (files: File[]) => void;
  onRemove: (id: string) => void;
}> = ({ items, disabled, onAdd, onRemove }) => {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  // Ecrã tátil: sem filtro no campo, para o Android mostrar «Ficheiros» além da câmara e da galeria.
  const [coarsePointer] = useState(() => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches);
  const take = (list: FileList | null) => { if (list?.length) onAdd(Array.from(list)); };

  return (
    <div>
      <p className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5" id="social-media-label">
        {t('Fotos e vídeos', 'Photos and videos', 'Fotos y vídeos')}{' '}
        <span className="font-normal text-slate-500">{t(`(opcional · até ${MEDIA_LIMITS.maxPhotos} fotos ou 1 vídeo)`, `(optional · up to ${MEDIA_LIMITS.maxPhotos} photos or 1 video)`, `(opcional · hasta ${MEDIA_LIMITS.maxPhotos} fotos o 1 vídeo)`)}</span>
      </p>
      <div
        onDragOver={(e) => { e.preventDefault(); if (!disabled) setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); if (!disabled) take(e.dataTransfer.files); }}
        className={`rounded-xl border-[1.5px] border-dashed px-4 py-3.5 flex flex-col sm:flex-row items-center gap-3 text-center sm:text-left ${over ? 'border-brand-500 bg-brand-100' : 'border-brand-200 bg-brand-50 dark:bg-slate-800/50'}`}
      >
        <span className="hidden w-10 h-10 rounded-xl bg-white dark:bg-slate-900 border border-brand-200 sm:grid place-items-center text-brand-600 shrink-0"><Upload size={18} aria-hidden /></span>
        <div className="flex-1 w-full">
          {/* Computador: arrastar ou escolher (sem mudanças). */}
          <button type="button" disabled={disabled} onClick={() => input.current?.click()} aria-describedby="social-media-hint"
            className="hidden sm:inline font-semibold text-sm text-slate-900 dark:text-white disabled:opacity-50">
            {t('Arraste para aqui ou ', 'Drag here or ', 'Arrastre aquí o ')}<span className="underline text-brand-700">{t('escolha do computador', 'choose from your computer', 'elija del ordenador')}</span>
          </button>
          {/* Telemóvel: dois botões a sério (maqueta aprovada a 10/12/2026). */}
          <div className="sm:hidden flex flex-col gap-2">
            <button type="button" disabled={disabled} onClick={() => input.current?.click()} aria-describedby="social-media-hint"
              className="min-h-[48px] w-full rounded-xl bg-brand-600 border border-brand-600 text-white font-semibold text-[15px] inline-flex items-center justify-center gap-2 disabled:opacity-50">
              <Upload size={18} aria-hidden />{t('Carregar fotos ou vídeos', 'Upload photos or videos', 'Subir fotos o vídeos')}
            </button>
            <button type="button" disabled={disabled} onClick={() => camera.current?.click()} aria-describedby="social-media-hint"
              className="min-h-[48px] w-full rounded-xl bg-white dark:bg-slate-900 border-[1.5px] border-brand-600 text-brand-700 dark:text-brand-300 font-semibold text-[15px] inline-flex items-center justify-center gap-2 disabled:opacity-50">
              <Camera size={18} aria-hidden />{t('Tirar foto ou gravar vídeo', 'Take a photo or record a video', 'Hacer una foto o grabar un vídeo')}
            </button>
          </div>
          <p id="social-media-hint" className="text-xs text-slate-500 mt-2.5 sm:mt-0.5">
            {t(`Fotos JPG, PNG, HEIC ou WebP até ${MEDIA_LIMITS.photoMaxBytes / MB} MB · vídeos MP4 ou MOV até ${formatDuration(MEDIA_LIMITS.videoMaxSeconds)}. Os ficheiros vão diretamente do seu navegador para o armazenamento, de forma privada, e são apagados ao fim de ${MEDIA_LIMITS.retentionDays} dias.`,
              `JPG, PNG, HEIC or WebP photos up to ${MEDIA_LIMITS.photoMaxBytes / MB} MB · MP4 or MOV videos up to ${MEDIA_LIMITS.videoMaxSeconds / 60} min. Files go straight from your browser to private storage and are deleted after ${MEDIA_LIMITS.retentionDays} days.`,
              `Fotos JPG, PNG, HEIC o WebP hasta ${MEDIA_LIMITS.photoMaxBytes / MB} MB · vídeos MP4 o MOV hasta ${MEDIA_LIMITS.videoMaxSeconds / 60} min. Los archivos van directamente de su navegador a un almacenamiento privado y se borran a los ${MEDIA_LIMITS.retentionDays} días.`)}
          </p>
        </div>
        <input ref={input} type="file" multiple hidden accept={mediaInputAccept(coarsePointer)}
          aria-labelledby="social-media-label" onChange={(e) => { take(e.target.files); e.target.value = ''; }} />
        {/* Câmara do telemóvel: «capture» abre-a logo, sem passar pela galeria. */}
        <input ref={camera} type="file" hidden capture="environment" accept="image/*,video/*"
          aria-labelledby="social-media-label" onChange={(e) => { take(e.target.files); e.target.value = ''; }} />
      </div>

      {items.length > 0 && (
        <ul className="flex flex-wrap gap-2.5 mt-2.5" aria-label={t('Ficheiros escolhidos', 'Chosen files', 'Archivos elegidos')}>
          {items.map((it) => (
            <li key={it.id} className="w-40 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden relative">
              <div className="h-24 bg-slate-200 dark:bg-slate-800 grid place-items-center overflow-hidden">
                {it.url && it.kind === 'photo' && <img src={it.url} alt="" className="w-full h-full object-cover" />}
                {it.url && it.kind === 'video' && <video src={it.url} muted playsInline preload="metadata" className="w-full h-full object-cover" aria-hidden />}
                {!it.url && <Film size={22} className="text-slate-500" aria-hidden />}
              </div>
              <button type="button" onClick={() => onRemove(it.id)} aria-label={t(`Retirar ${it.name}`, `Remove ${it.name}`, `Quitar ${it.name}`)}
                className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/60 text-white grid place-items-center"><X size={13} aria-hidden /></button>
              <div className="px-2.5 py-2 text-[11px] text-slate-500">
                <b className="block text-slate-900 dark:text-slate-100 truncate" title={it.name}>{it.name}</b>
                {[it.width && it.height ? `${it.width} × ${it.height}` : '', it.durationSec ? formatDuration(it.durationSec) : '', sizeLabel(it.size)].filter(Boolean).join(' · ')}
                {it.status === 'error' && <p role="alert" className="text-red-700 mt-1">{it.error}</p>}
                {(it.status === 'preparing' || it.status === 'uploading') && (
                  <div aria-live="polite">
                    <div className="h-1 bg-slate-200 rounded-full mt-1.5 overflow-hidden"><div className="h-full bg-brand-500" style={{ width: `${Math.round(it.progress * 100)}%` }} /></div>
                    <span className="inline-flex items-center gap-1 mt-1"><Loader2 size={11} className="animate-spin" aria-hidden />
                      {it.status === 'preparing'
                        ? t(`A reduzir para 1080p… ${Math.round(it.progress * 100)} %`, `Reducing to 1080p… ${Math.round(it.progress * 100)}%`, `Reduciendo a 1080p… ${Math.round(it.progress * 100)} %`)
                        : t(`A enviar… ${Math.round(it.progress * 100)} %`, `Uploading… ${Math.round(it.progress * 100)}%`, `Enviando… ${Math.round(it.progress * 100)} %`)}
                    </span>
                  </div>
                )}
                {it.status === 'done' && <span className="block text-brand-700 mt-0.5">{t('enviado', 'uploaded', 'enviado')}</span>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default SocialMediaPicker;
