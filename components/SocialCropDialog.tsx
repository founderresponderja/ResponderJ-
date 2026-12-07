// Redes sociais · «Ajustar o corte» (Social PR 1, maqueta aprovada a 07/12/2026).
// Uma moldura por rede, com a proporção dessa rede; para vídeos, também o trecho a usar.
import React, { useMemo, useRef, useState } from 'react';
import { Check, Minus, Plus, X } from 'lucide-react';
import DialogPanel from './ui/DialogPanel';
import { useT } from '../utils/i18n';
import { NETWORK_MEDIA, cropFromView, formatDuration, type MediaPlatform } from '../shared/social-media';
import type { MediaItem } from './SocialMediaPicker';

export type CropView = { cx: number; cy: number; zoom: number };
export const DEFAULT_VIEW: CropView = { cx: 0.5, cy: 0.5, zoom: 1 };
export type Trim = { start: number; end: number };

const STAGE_W = 620;
const STAGE_H = 360;

const SocialCropDialog: React.FC<{
  item: MediaItem;
  platforms: MediaPlatform[];
  initialPlatform: MediaPlatform;
  views: Record<string, CropView>;
  trim: Trim | null;
  onSave: (views: Record<string, CropView>, trim: Trim | null) => void;
  onClose: () => void;
}> = ({ item, platforms, initialPlatform, views, trim, onSave, onClose }) => {
  const t = useT();
  const [platform, setPlatform] = useState<MediaPlatform>(initialPlatform);
  const [draft, setDraft] = useState<Record<string, CropView>>(views);
  const [range, setRange] = useState<Trim>(trim ?? { start: 0, end: item.durationSec || 0 });
  const drag = useRef<{ x: number; y: number; view: CropView } | null>(null);
  const w = item.width || 1;
  const h = item.height || 1;
  const scale = Math.min(STAGE_W / w, STAGE_H / h);
  const key = (p: MediaPlatform) => `${item.id}|${p}`;
  const view = draft[key(platform)] ?? DEFAULT_VIEW;
  const ratio = item.kind === 'video' ? NETWORK_MEDIA[platform].video : NETWORK_MEDIA[platform].photo;
  const crop = useMemo(() => cropFromView(w, h, ratio, view), [w, h, ratio, view]);
  const setView = (v: CropView) => setDraft((d) => ({ ...d, [key(platform)]: v }));

  // Mover pelo centro do corte: o centro nunca leva a moldura para fora da imagem (cropFromView limita).
  const move = (dx: number, dy: number) => {
    const c = cropFromView(w, h, ratio, { cx: view.cx + dx, cy: view.cy + dy, zoom: view.zoom });
    setView({ cx: (c.left + c.width / 2) / w, cy: (c.top + c.height / 2) / h, zoom: view.zoom });
  };
  const zoomBy = (f: number) => setView({ ...view, zoom: Math.min(5, Math.max(1, view.zoom * f)) });

  const onKey = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 0.1 : 0.02;
    const map: Record<string, () => void> = {
      ArrowLeft: () => move(-step, 0), ArrowRight: () => move(step, 0), ArrowUp: () => move(0, -step), ArrowDown: () => move(0, step),
      '+': () => zoomBy(1.15), '=': () => zoomBy(1.15), '-': () => zoomBy(1 / 1.15),
    };
    if (map[e.key]) { e.preventDefault(); map[e.key](); }
  };

  const duration = item.durationSec || 0;
  const xMax = NETWORK_MEDIA.twitter.maxVideoSeconds || Infinity;

  return (
    <div role="presentation" className="fixed inset-0 z-50 bg-black/50 grid place-items-center p-4" onClick={onClose}>
      <DialogPanel onClose={onClose} labelledBy="dlg-social-crop" onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 p-5 shadow-xl">
        <div className="flex items-center justify-between mb-3">
          <h3 id="dlg-social-crop" className="text-base font-bold text-slate-900 dark:text-white">{t('Ajustar o corte', 'Adjust the crop', 'Ajustar el recorte')} · {item.name}</h3>
          <button type="button" onClick={onClose} aria-label={t('Fechar', 'Close', 'Cerrar')} className="text-slate-500 hover:text-slate-700"><X size={18} /></button>
        </div>
        <div className="grid md:grid-cols-[1fr_230px] gap-5">
          <div>
            <div className="relative mx-auto bg-slate-900 rounded-xl overflow-hidden select-none touch-none" style={{ width: w * scale, height: h * scale, maxWidth: '100%' }}>
              {item.kind === 'photo'
                ? <img src={item.url || ''} alt="" draggable={false} className="w-full h-full" />
                : <video src={item.url || ''} muted playsInline preload="metadata" className="w-full h-full" aria-hidden />}
              <div
                role="slider" tabIndex={0} onKeyDown={onKey}
                aria-label={t(`Moldura do corte para ${NETWORK_MEDIA[platform].label} (${ratio}). Setas para mover, + e − para aproximar.`, `Crop frame for ${NETWORK_MEDIA[platform].label} (${ratio}). Arrows to move, + and − to zoom.`, `Marco del recorte para ${NETWORK_MEDIA[platform].label} (${ratio}). Flechas para mover, + y − para acercar.`)}
                aria-valuemin={1} aria-valuemax={5} aria-valuenow={Number(view.zoom.toFixed(2))}
                aria-valuetext={`${Math.round(view.cx * 100)} %, ${Math.round(view.cy * 100)} %, ×${view.zoom.toFixed(1)}`}
                onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, view }; }}
                onPointerMove={(e) => {
                  if (!drag.current) return;
                  const s = drag.current;
                  const c = cropFromView(w, h, ratio, { cx: s.view.cx + (e.clientX - s.x) / (w * scale), cy: s.view.cy + (e.clientY - s.y) / (h * scale), zoom: s.view.zoom });
                  setView({ cx: (c.left + c.width / 2) / w, cy: (c.top + c.height / 2) / h, zoom: s.view.zoom });
                }}
                onPointerUp={() => { drag.current = null; }}
                onWheel={(e) => zoomBy(e.deltaY < 0 ? 1.08 : 1 / 1.08)}
                className="absolute border-2 border-white rounded cursor-move focus:outline-none focus:ring-4 focus:ring-brand-300"
                style={{ left: crop.left * scale, top: crop.top * scale, width: crop.width * scale, height: crop.height * scale, boxShadow: '0 0 0 9999px rgba(0,0,0,.45)' }}
              />
            </div>
            <div className="flex items-center gap-2 mt-2">
              <button type="button" onClick={() => zoomBy(1 / 1.15)} aria-label={t('Afastar', 'Zoom out', 'Alejar')} className="w-8 h-8 rounded-lg border border-slate-300 grid place-items-center"><Minus size={14} /></button>
              <button type="button" onClick={() => zoomBy(1.15)} aria-label={t('Aproximar', 'Zoom in', 'Acercar')} className="w-8 h-8 rounded-lg border border-slate-300 grid place-items-center"><Plus size={14} /></button>
              <p className="text-xs text-slate-500">{t('Arraste a moldura para escolher a parte que aparece. Use a roda do rato, ou os botões − e +, para aproximar. No teclado: setas para mover, + e − para aproximar.', 'Drag the frame to choose what shows. Use the mouse wheel, or the − and + buttons, to zoom. Keyboard: arrows to move, + and − to zoom.', 'Arrastre el marco para elegir lo que se ve. Use la rueda del ratón, o los botones − y +, para acercar. Teclado: flechas para mover, + y − para acercar.')}</p>
            </div>
            {item.kind === 'video' && duration > 0 && (
              <fieldset className="mt-4">
                <legend className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">{t('Vídeo · trecho a usar', 'Video · section to use', 'Vídeo · tramo a usar')}</legend>
                <div className="grid sm:grid-cols-2 gap-3">
                  <label className="text-xs text-slate-600">{t('Início', 'Start', 'Inicio')}: {formatDuration(range.start)}
                    <input type="range" min={0} max={duration} step={0.5} value={range.start} className="w-full accent-brand-600"
                      onChange={(e) => setRange((r) => ({ start: Math.min(Number(e.target.value), r.end - 1), end: r.end }))} />
                  </label>
                  <label className="text-xs text-slate-600">{t('Fim', 'End', 'Fin')}: {formatDuration(range.end)}
                    <input type="range" min={0} max={duration} step={0.5} value={range.end} className="w-full accent-brand-600"
                      onChange={(e) => setRange((r) => ({ start: r.start, end: Math.max(Number(e.target.value), r.start + 1) }))} />
                  </label>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  {t(`${formatDuration(range.start)} – ${formatDuration(range.end)} (${formatDuration(range.end - range.start)}). O mesmo trecho serve para todas as redes; no X usam-se no máximo ${formatDuration(xMax)} a partir do início do trecho.`,
                    `${formatDuration(range.start)} – ${formatDuration(range.end)} (${formatDuration(range.end - range.start)}). The same section is used for every network; on X at most ${formatDuration(xMax)} from its start.`,
                    `${formatDuration(range.start)} – ${formatDuration(range.end)} (${formatDuration(range.end - range.start)}). El mismo tramo sirve para todas las redes; en X se usan como máximo ${formatDuration(xMax)} desde su inicio.`)}
                </p>
              </fieldset>
            )}
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">{t('Formato de cada rede', 'Each network\'s format', 'Formato de cada red')}</p>
            <ul className="space-y-1.5">
              {platforms.map((p) => {
                const r = item.kind === 'video' ? NETWORK_MEDIA[p].video : NETWORK_MEDIA[p].photo;
                const adjusted = !!draft[key(p)];
                return (
                  <li key={p}>
                    <button type="button" aria-pressed={platform === p} onClick={() => setPlatform(p)}
                      className={`w-full flex justify-between items-center rounded-xl border px-3 py-2 text-sm ${platform === p ? 'border-brand-500 bg-brand-50' : 'border-slate-200 bg-white dark:bg-slate-900'}`}>
                      <span>{NETWORK_MEDIA[p].label} <span className="text-xs text-slate-500">{r}</span></span>
                      {adjusted ? <span className="text-xs font-semibold text-brand-700">{t('ajustado', 'adjusted', 'ajustado')}</span> : <Check size={14} className="text-brand-600" aria-label={t('automático', 'automatic', 'automático')} />}
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="text-xs text-slate-500 mt-2">{t('✓ = corte automático ao centro, já pronto. Só ajusta se quiser.', '✓ = automatic centred crop, ready. Adjust only if you want.', '✓ = recorte automático centrado, ya listo. Ajústelo solo si quiere.')}</p>
            <div className="flex gap-2 mt-3">
              <button type="button" onClick={() => onSave(draft, item.kind === 'video' && duration > 0 && (range.start > 0 || range.end < duration) ? range : null)}
                className="px-3 py-2 rounded-lg bg-brand-600 text-white text-xs font-semibold hover:bg-brand-700">{t('Guardar corte', 'Save crop', 'Guardar recorte')}</button>
              <button type="button" onClick={() => { setDraft((d) => { const n = { ...d }; delete n[key(platform)]; return n; }); }}
                className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold">{t('Repor automático', 'Reset to automatic', 'Restablecer automático')}</button>
            </div>
          </div>
        </div>
      </DialogPanel>
    </div>
  );
};

export default SocialCropDialog;
