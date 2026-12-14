// Redes sociais · fotos e vídeos já no formato de cada rede (Social PR 1, maqueta aprovada a 07/12/2026).
import React, { useState } from 'react';
import { Crop, Download, Loader2, Scissors } from 'lucide-react';
import { useT } from '../utils/i18n';
import { notifyError, notifySuccess } from '../utils/notify';
import { NETWORK_MEDIA, cropFromView, formatDuration, outputSize, trimFor, type CropRect, type MediaPlatform } from '../shared/social-media';
import { canProcessVideo, convertVideo, cropPhoto, saveOrDownload } from '../utils/social-media-client';
import { DEFAULT_VIEW, type CropView, type Trim } from './SocialCropDialog';
import type { MediaItem } from './SocialMediaPicker';

/** Mostra só a parte cortada, sem processar o ficheiro (a conversão só acontece ao descarregar). */
const CroppedView: React.FC<{ item: MediaItem; crop: CropRect; ratio: string; badge: string }> = ({ item, crop, ratio, badge }) => {
  const [rw, rh] = ratio.split(':').map(Number);
  const w = item.width || 1;
  const h = item.height || 1;
  const style: React.CSSProperties = {
    position: 'absolute',
    width: `${(w / crop.width) * 100}%`, height: `${(h / crop.height) * 100}%`,
    left: `${(-crop.left / crop.width) * 100}%`, top: `${(-crop.top / crop.height) * 100}%`,
    maxWidth: 'none',
  };
  return (
    <div className="relative rounded-xl overflow-hidden bg-slate-800" style={{ aspectRatio: `${rw} / ${rh}` }}>
      {item.kind === 'photo'
        ? <img src={item.url || ''} alt="" style={style} />
        : <video src={item.url || ''} muted playsInline controls={false} preload="metadata" style={style} aria-hidden />}
      <span className="absolute left-2 top-2 bg-black/60 text-white text-[10px] font-semibold px-1.5 py-0.5 rounded">{badge}</span>
    </div>
  );
};

const SocialMediaPreview: React.FC<{
  items: MediaItem[];
  platform: MediaPlatform;
  views: Record<string, CropView>;
  trims: Record<string, Trim>;
  baseName: string;
  onAdjust: (itemId: string) => void;
}> = ({ items, platform, views, trims, baseName, onAdjust }) => {
  const t = useT();
  const [working, setWorking] = useState<string | null>(null);
  const net = NETWORK_MEDIA[platform];
  const videoOk = canProcessVideo();

  const cropOf = (it: MediaItem) => {
    const ratio = it.kind === 'video' ? net.video : net.photo;
    return { ratio, crop: cropFromView(it.width || 1, it.height || 1, ratio, views[`${it.id}|${platform}`] ?? DEFAULT_VIEW) };
  };

  const download = async () => {
    try {
      for (const [i, it] of items.entries()) {
        if (!it.url) continue;
        const suffix = items.length > 1 ? `-${i + 1}` : '';
        const name = `${baseName}-${net.label.toLowerCase()}${suffix}`;
        const canCut = !!it.width && !!it.height && (it.kind === 'photo' || videoOk);
        if (!canCut) {
          // Sem medidas (ex.: HEIC no Chrome) ou sem WebCodecs: vai o original.
          const blob = await (await fetch(it.url)).blob();
          await saveOrDownload(blob, `${name}.${it.name.split('.').pop() || 'bin'}`);
          continue;
        }
        const { crop } = cropOf(it);
        const out = outputSize(crop, it.kind);
        setWorking(t(`A preparar ${it.kind === 'video' ? 'o vídeo' : 'a foto'} para ${net.label}…`, `Preparing the ${it.kind === 'video' ? 'video' : 'photo'} for ${net.label}…`, `Preparando ${it.kind === 'video' ? 'el vídeo' : 'la foto'} para ${net.label}…`));
        if (it.kind === 'photo') {
          await saveOrDownload(await cropPhoto(it.url, crop, out), `${name}.jpg`);
        } else {
          const source = await (await fetch(it.url)).blob();
          const trim = trimFor(platform, it.durationSec || 0, trims[it.id] ?? null);
          const blob = await convertVideo(source, { crop, trim, width: out.width, height: out.height }, (p) =>
            setWorking(t(`A preparar o vídeo para ${net.label} (${cropOf(it).ratio})… ${Math.round(p * 100)} %. Isto acontece no seu dispositivo e não gasta gerações. Não feche a página.`,
              `Preparing the video for ${net.label} (${cropOf(it).ratio})… ${Math.round(p * 100)}%. This happens on your device and uses no generations. Don't close the page.`,
              `Preparando el vídeo para ${net.label} (${cropOf(it).ratio})… ${Math.round(p * 100)} %. Esto ocurre en su dispositivo y no gasta generaciones. No cierre la página.`)));
          await saveOrDownload(blob, `${name}.mp4`);
        }
      }
      notifySuccess(t('Pronto.', 'Done.', 'Listo.'));
    } catch (e: any) {
      notifyError(e?.message || t('Não foi possível preparar o ficheiro.', 'Could not prepare the file.', 'No se pudo preparar el archivo.'));
    } finally {
      setWorking(null);
    }
  };

  const video = items.find((i) => i.kind === 'video');
  const overX = !!video && platform === 'twitter' && (video.durationSec || 0) > (net.maxVideoSeconds || Infinity) && !trims[video.id];
  const shown = items.slice(0, 4);

  return (
    <div>
      <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
        {video ? t(`Vídeo para o ${net.label}`, `Video for ${net.label}`, `Vídeo para ${net.label}`) : t(`Fotos para o ${net.label}`, `Photos for ${net.label}`, `Fotos para ${net.label}`)}
      </p>
      <div className={`grid gap-2 ${shown.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {shown.map((it) => {
          const canCrop = !!it.width && !!it.height && !!it.url;
          const { ratio, crop } = cropOf(it);
          return (
            <div key={it.id}>
              {canCrop
                ? <CroppedView item={it} crop={crop} ratio={ratio} badge={`${it.kind === 'video' ? t('Vídeo', 'Video', 'Vídeo') : t('Foto', 'Photo', 'Foto')} · ${ratio}`} />
                : <div className="rounded-xl bg-slate-100 dark:bg-slate-800 p-3 text-xs text-slate-600">{t(`«${it.name}» não pode ser cortado neste browser. Descarrega-se o original.`, `«${it.name}» can't be cropped in this browser. The original is downloaded.`, `«${it.name}» no se puede recortar en este navegador. Se descarga el original.`)}</div>}
              {canCrop && (it.kind === 'photo' || videoOk) && (
                <button type="button" onClick={() => onAdjust(it.id)} className="mt-1.5 w-full inline-flex justify-center items-center gap-1.5 px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold">
                  {it.kind === 'video' ? <Scissors size={13} aria-hidden /> : <Crop size={13} aria-hidden />}
                  {it.kind === 'video' ? t('Trecho e corte', 'Section and crop', 'Tramo y recorte') : t('Ajustar corte', 'Adjust crop', 'Ajustar recorte')}
                </button>
              )}
            </div>
          );
        })}
      </div>
      {items.length > shown.length && <p className="text-xs text-slate-500 mt-1">{t(`+ ${items.length - shown.length} fotos`, `+ ${items.length - shown.length} photos`, `+ ${items.length - shown.length} fotos`)}</p>}
      {overX && (
        <p className="text-xs text-amber-700 mt-2" role="status">{t(`O vídeo tem ${formatDuration(video!.durationSec || 0)}; o X aceita até ${formatDuration(net.maxVideoSeconds!)}. Vão os primeiros ${formatDuration(net.maxVideoSeconds!)}, ou escolha o trecho em «Trecho e corte».`, `The video is ${formatDuration(video!.durationSec || 0)}; X accepts up to ${formatDuration(net.maxVideoSeconds!)}. The first ${formatDuration(net.maxVideoSeconds!)} are used, or choose the section in «Section and crop».`, `El vídeo dura ${formatDuration(video!.durationSec || 0)}; X acepta hasta ${formatDuration(net.maxVideoSeconds!)}. Se usan los primeros ${formatDuration(net.maxVideoSeconds!)}, o elija el tramo en «Tramo y recorte».`)}</p>
      )}
      {video && !videoOk && (
        <p className="text-xs text-amber-700 mt-2">{t('Este navegador não consegue cortar vídeos. Pode descarregar o vídeo original. Para os cortes, use uma versão recente do Chrome, do Edge, do Safari ou do Firefox.', 'This browser cannot crop videos. You can download the original video. For crops, use a recent Chrome, Edge, Safari or Firefox.', 'Este navegador no puede recortar vídeos. Puede descargar el vídeo original. Para los recortes, use una versión reciente de Chrome, Edge, Safari o Firefox.')}</p>
      )}
      <button type="button" onClick={download} disabled={!!working || !items.some((i) => i.url)}
        className="mt-2 w-full inline-flex justify-center items-center gap-1.5 px-3 py-1.5 rounded-lg border border-brand-600 text-brand-700 dark:text-brand-300 text-xs font-semibold hover:bg-brand-50 dark:hover:bg-brand-900/30 disabled:opacity-50">
        {working ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Download size={14} aria-hidden />}
        {video ? t(`Descarregar vídeo do ${net.label}`, `Download ${net.label} video`, `Descargar vídeo de ${net.label}`) : t(`Descarregar ${items.length > 1 ? 'fotos' : 'foto'} do ${net.label}`, `Download ${net.label} ${items.length > 1 ? 'photos' : 'photo'}`, `Descargar ${items.length > 1 ? 'fotos' : 'foto'} de ${net.label}`)}
      </button>
      {working && <p className="text-xs text-slate-600 mt-1.5" role="status">{working}</p>}
      <p className="text-[11px] text-slate-500 mt-2 leading-snug">{t('Cada rede tem o seu formato: LinkedIn 1:1 · X 16:9 · Instagram 4:5 (vídeo 9:16) · Facebook 4:5 · TikTok 9:16. O original não é alterado.', 'Each network has its own format: LinkedIn 1:1 · X 16:9 · Instagram 4:5 (video 9:16) · Facebook 4:5 · TikTok 9:16. The original is not changed.', 'Cada red tiene su formato: LinkedIn 1:1 · X 16:9 · Instagram 4:5 (vídeo 9:16) · Facebook 4:5 · TikTok 9:16. El original no se modifica.')}</p>
    </div>
  );
};

export default SocialMediaPreview;
