// Social · Carrossel do Instagram (maqueta aprovada pelo Luís a 08/12/2026: Social-carrossel-maqueta.png).
// 1 carrossel = 1 geração; imagens 4:5 com texto curto (a IA pode errar letras: aviso); só Profissional e
// Agência. O plano das imagens vem de POST /api/social/carousel; cada imagem é pedida à parte.
import React, { useEffect, useRef, useState } from 'react';
import { useT } from '../utils/i18n';
import { ChevronLeft, ChevronRight, Download, Images, Loader2, RefreshCw, Trash2, AlertTriangle, Minus, Plus } from 'lucide-react';
import { notifyError } from '../utils/notify';
import { downloadBlob, fetchBytes, makeZip, type ZipEntry } from '../utils/zip';
import { extensionFor, safeName } from '../shared/social-export';
import { carouselFileName, insistWhileBusy, moveSlide, removeSlide, withSwipeHint } from '../shared/social-carousel';

const MIN = 2;
const MAX = 10;

interface SlideImage { id: number; imageUrl: string; altText: string }
interface Slide { overlayText: string; description: string; image: SlideImage | null; status: 'waiting' | 'working' | 'done' | 'error'; attemptsLeft: number }

interface Props {
  api: (path: string, init?: RequestInit) => Promise<any>;
  allowed: boolean;
  draftsId: number;
  idea: string;
  language: string;
  caption: string;
  onCaption: (text: string) => void;
  carouselId: number | null;
  /** O carrossel `id` foi criado para o rascunho `draftsId` (pode já não ser o rascunho aberto). */
  onCreated: (draftsId: number, id: number) => void;
  remaining: number;
  limitReached: boolean;
  onUsageChange: () => void;
  onGoToPlans?: () => void;
}

const SocialCarouselPanel: React.FC<Props> = ({ api, allowed, draftsId, idea, language, caption, onCaption, carouselId, onCreated, remaining, limitReached, onUsageChange, onGoToPlans }) => {
  const t = useT();
  const [count, setCount] = useState(5);
  const [hint, setHint] = useState('');
  const [slides, setSlides] = useState<Slide[]>([]);
  const slidesRef = useRef<Slide[]>([]);
  slidesRef.current = slides;
  const [order, setOrder] = useState<number[]>([]);
  const [pos, setPos] = useState(0);
  const [id, setId] = useState<number | null>(carouselId);
  const [planning, setPlanning] = useState(false);
  const [zipping, setZipping] = useState(false);
  // Pedidos de imagem que restam ao carrossel inteiro (teto do servidor; só volta quando a Google recusa por falta de capacidade).
  const [callsLeft, setCallsLeft] = useState<number | null>(null);
  const run = useRef(0);
  const touchX = useRef<number | null>(null);
  // Carrossel que este painel já mostra (o acabado de criar não se volta a carregar: isso parava as imagens).
  const shown = useRef<{ draftsId: number; id: number | null }>({ draftsId, id: carouselId });

  // Reabrir um carrossel guardado (histórico) ou limpar quando muda o rascunho.
  useEffect(() => {
    if (shown.current.draftsId === draftsId && shown.current.id === carouselId && (carouselId === null || slides.length)) return;
    shown.current = { draftsId, id: carouselId };
    run.current += 1;
    setPlanning(false);
    setCallsLeft(null);
    setId(carouselId);
    setPos(0);
    if (!carouselId) { setSlides([]); setOrder([]); return; }
    let alive = true;
    api(`/api/social/carousel/${carouselId}`).then((data) => {
      if (!alive) return;
      const list: Slide[] = (data.slides || []).map((s: any) => ({
        overlayText: s.overlayText, description: s.description, image: s.image,
        status: s.image ? 'done' : 'error', attemptsLeft: Math.max(0, (data.attemptsPerSlide || 3) - (s.attempts || 0)),
      }));
      setSlides(list);
      setOrder(list.map((_, i) => i));
      setCallsLeft(typeof data.callsLeft === 'number' ? data.callsLeft : null);
    }).catch((e: any) => notifyError(e?.message || t('Não foi possível abrir o carrossel.', 'Could not open the carousel.', 'No se pudo abrir el carrusel.')));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carouselId, draftsId]);

  // Ao sair do painel (Nova ideia, Gerar de novo), o ciclo das imagens para (revisor de PR, #131).
  useEffect(() => () => { run.current += 1; }, []);

  const patch = (i: number, p: Partial<Slide>) => setSlides((list) => list.map((s, k) => (k === i ? { ...s, ...p } : s)));

  /** Falso: a IA continua sobrecarregada, não vale a pena pedir as seguintes. */
  const makeImage = async (carousel: number, i: number, token: number): Promise<boolean> => {
    patch(i, { status: 'working' });
    try {
      const data: any = await insistWhileBusy(() => api(`/api/social/carousel/${carousel}/slides/${i}/image`, { method: 'POST', body: '{}' }), (e: any) => e?.code === 'ai_busy', () => run.current === token);
      if (run.current !== token) return false;
      patch(i, { status: 'done', image: { id: data.id, imageUrl: data.imageUrl, altText: data.altText }, attemptsLeft: data.attemptsLeft });
      if (typeof data.callsLeft === 'number') setCallsLeft(data.callsLeft);
      return true;
    } catch (e: any) {
      if (run.current !== token) return false;
      if (typeof e?.callsLeft === 'number') setCallsLeft(e.callsLeft);
      // Se a imagem já existia (Refazer), continua lá; só falhou a nova versão.
      patch(i, { status: slidesRef.current[i]?.image ? 'done' : 'error', ...(e?.code === 'social_carousel_attempts' || e?.code === 'social_carousel_calls' ? { attemptsLeft: 0 } : {}) });
      if (e?.code === 'social_carousel_attempts' || e?.code === 'social_carousel_calls' || e?.code === 'ai_busy') notifyError(e.message);
      return e?.code !== 'ai_busy';
    }
  };

  const create = async () => {
    setPlanning(true);
    const token = ++run.current;
    try {
      const forDrafts = draftsId;
      const data = await api('/api/social/carousel', { method: 'POST', body: JSON.stringify({ draftsId, idea, caption, hint, slides: count, language }) });
      onUsageChange();
      // Entretanto abriu-se outro rascunho: o carrossel fica ligado ao rascunho certo e este painel não lhe toca.
      if (run.current !== token) { onCreated(forDrafts, data.id); return; }
      const list: Slide[] = (data.slides || []).map((s: any) => ({ overlayText: s.overlayText, description: s.description, image: null, status: 'waiting', attemptsLeft: data.attemptsPerSlide || 3 }));
      setSlides(list);
      setOrder(list.map((_, i) => i));
      setPos(0);
      setId(data.id);
      setCallsLeft(typeof data.callsLeft === 'number' ? data.callsLeft : null);
      shown.current = { draftsId, id: data.id };
      onCreated(forDrafts, data.id);
      onCaption(withSwipeHint(caption, language));
      setPlanning(false);
      // Uma de cada vez: cada pedido cabe no tempo da função e as imagens aparecem à medida que ficam prontas.
      for (let i = 0; i < list.length; i++) {
        if (run.current !== token) return;
        if (await makeImage(data.id, i, token)) continue;
        // As que faltam ficam com «Tentar outra vez».
        if (run.current === token) setSlides((all) => all.map((s) => (s.status === 'waiting' ? { ...s, status: 'error' } : s)));
        return;
      }
    } catch (e: any) {
      if (e?.code === 'social_monthly_limit') onUsageChange();
      notifyError(e?.message || t('Não foi possível criar o carrossel.', 'Could not create the carousel.', 'No se pudo crear el carrusel.'));
    } finally {
      if (run.current === token || !slidesRef.current.length) setPlanning(false);
    }
  };

  const redo = (i: number) => { if (id) void makeImage(id, i, run.current); };

  const download = async () => {
    setZipping(true);
    try {
      const base = safeName(idea, 30);
      const entries: ZipEntry[] = [{ name: `${base}-instagram.txt`, text: caption }];
      let position = 0;
      for (const i of order) {
        const s = slides[i];
        if (!s?.image) continue;
        const { bytes, mime } = await fetchBytes(s.image.imageUrl);
        entries.push({ name: carouselFileName(base, position, extensionFor(mime)), bytes });
        entries.push({ name: carouselFileName(base, position, 'txt').replace(/\.txt$/, '-texto-alternativo.txt'), text: s.image.altText || s.description });
        position += 1;
      }
      downloadBlob(makeZip(entries), `${base}-carrossel.zip`);
    } catch (e: any) {
      notifyError(e?.message || t('Não foi possível criar o ZIP.', 'Could not create the ZIP.', 'No se pudo crear el ZIP.'));
    } finally {
      setZipping(false);
    }
  };

  if (!allowed) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-100 dark:bg-slate-800 p-4 text-xs text-slate-600 dark:text-slate-300">
        <p>{t('O carrossel do Instagram está nos planos Profissional e Agência.', 'The Instagram carousel is in the Professional and Agency plans.', 'El carrusel de Instagram está en los planes Profesional y Agencia.')}</p>
        {onGoToPlans && <button type="button" onClick={onGoToPlans} className="mt-3 inline-flex px-3 py-1.5 rounded-lg bg-brand-600 text-white font-semibold">{t('Ver planos', 'See plans', 'Ver planes')}</button>}
      </div>
    );
  }

  // ---- Antes de criar: número de imagens e o que devem mostrar ----
  if (!slides.length) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-100 dark:bg-slate-800 p-3.5 text-xs text-slate-600 dark:text-slate-300">
        <p id="carousel-count-label" className="font-semibold text-slate-700 dark:text-slate-200">{t('Quantas imagens?', 'How many images?', '¿Cuántas imágenes?')}</p>
        <div className="flex items-center gap-2 my-2" role="group" aria-labelledby="carousel-count-label">
          <button type="button" onClick={() => setCount((c) => Math.max(MIN, c - 1))} disabled={count <= MIN} aria-label={t('Menos uma imagem', 'One image fewer', 'Una imagen menos')} className="w-7 h-7 inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 disabled:opacity-40"><Minus size={14} aria-hidden /></button>
          <span className="text-lg font-bold text-slate-800 dark:text-white w-6 text-center" aria-live="polite">{count}</span>
          <button type="button" onClick={() => setCount((c) => Math.min(MAX, c + 1))} disabled={count >= MAX} aria-label={t('Mais uma imagem', 'One more image', 'Una imagen más')} className="w-7 h-7 inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 disabled:opacity-40"><Plus size={14} aria-hidden /></button>
          <span className="text-[11px]">{t('de 2 a 10 · formato 4:5 (vertical, o que o Instagram mostra maior)', '2 to 10 · 4:5 format (vertical, shown bigger on Instagram)', 'de 2 a 10 · formato 4:5 (vertical, el que Instagram muestra más grande)')}</span>
        </div>
        <label htmlFor="carousel-hint" className="block font-semibold text-slate-700 dark:text-slate-200 mt-2 mb-1">{t('O que deve mostrar? (opcional)', 'What should it show? (optional)', '¿Qué debe mostrar? (opcional)')}</label>
        <input id="carousel-hint" value={hint} maxLength={300} onChange={(e) => setHint(e.target.value)}
          placeholder={t('Ex.: o forno de manhã, a massa, o pastel a sair, a canela, a montra', 'E.g.: the oven in the morning, the dough, the pastry coming out, the cinnamon, the shop window', 'Ej.: el horno por la mañana, la masa, el pastel saliendo, la canela, el escaparate')}
          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500" />
        <button type="button" onClick={create} disabled={planning || limitReached}
          className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-600 text-white font-semibold disabled:opacity-50">
          {planning ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Images size={14} aria-hidden />} {t('Gerar carrossel · 1 geração', 'Generate carousel · 1 generation', 'Generar carrusel · 1 generación')}
        </button>
        <p className="mt-2 text-[11px]">
          {remaining === -1
            ? t('O carrossel inteiro conta 1 geração.', 'The whole carousel counts as 1 generation.', 'El carrusel entero cuenta como 1 generación.')
            : t(`O carrossel inteiro conta 1 geração. Restam ${remaining} este mês.`, `The whole carousel counts as 1 generation. ${remaining} left this month.`, `El carrusel entero cuenta como 1 generación. Quedan ${remaining} este mes.`)}
        </p>
        <p className="mt-2 text-[11px] text-slate-500">{t('A IA planeia primeiro as imagens com o mesmo estilo, cores e luz; depois gera uma de cada vez e mostra-as à medida que ficam prontas.', 'The AI first plans the images with the same style, colours and light; then it makes them one at a time and shows each as it is ready.', 'La IA planifica primero las imágenes con el mismo estilo, colores y luz; después las genera una a una y las muestra a medida que están listas.')}</p>
      </div>
    );
  }

  // ---- Carrossel: imagem grande, miniaturas pela ordem, ações ----
  const doneCount = slides.filter((s) => s.status === 'done').length;
  const working = slides.findIndex((s) => s.status === 'working');
  const current = slides[order[pos]];
  const n = order.length;
  const left = (s: Slide | undefined) => (s ? Math.min(s.attemptsLeft, callsLeft ?? s.attemptsLeft) : 0);
  const go = (d: number) => setPos((p) => Math.min(n - 1, Math.max(0, p + d)));
  const slideLabel = (k: number) => t(`Imagem ${k + 1} de ${n}`, `Image ${k + 1} of ${n}`, `Imagen ${k + 1} de ${n}`);

  return (
    <div className="text-xs">
      {working !== -1 && (
        <div className="mb-2">
          <div className="h-1.5 rounded bg-slate-200 overflow-hidden"><div className="h-full bg-brand-600" style={{ width: `${Math.round((doneCount / slides.length) * 100)}%` }} /></div>
          <p className="mt-1 text-slate-500" aria-live="polite">{t(`A gerar a imagem ${working + 1} de ${slides.length}…`, `Generating image ${working + 1} of ${slides.length}…`, `Generando la imagen ${working + 1} de ${slides.length}…`)}</p>
        </div>
      )}
      <div role="region" aria-roledescription={t('carrossel', 'carousel', 'carrusel')} aria-label={t('Carrossel do Instagram', 'Instagram carousel', 'Carrusel de Instagram')}
        className="relative aspect-[4/5] rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800"
        onTouchStart={(e) => { touchX.current = e.touches[0]?.clientX ?? null; }}
        onTouchEnd={(e) => { const x0 = touchX.current; const x1 = e.changedTouches[0]?.clientX; touchX.current = null; if (x0 != null && x1 != null && Math.abs(x1 - x0) > 40) go(x1 < x0 ? 1 : -1); }}>
        {current?.image ? (
          <img src={current.image.imageUrl} alt={current.image.altText || current.description} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-slate-500 p-4 text-center">
            {current?.status === 'error'
              ? <><AlertTriangle size={18} aria-hidden /><span>{t('Esta imagem não foi gerada.', 'This image was not generated.', 'Esta imagen no se ha generado.')}</span></>
              : <><Loader2 size={18} className="animate-spin" aria-hidden /><span>{t('A preparar…', 'Preparing…', 'Preparando…')}</span></>}
          </div>
        )}
        <span className="absolute top-2 right-2 rounded-full bg-black/60 text-white px-2 py-0.5 text-[11px]" aria-live="polite">{pos + 1} / {n}</span>
        {pos > 0 && <button type="button" onClick={() => go(-1)} aria-label={t('Imagem anterior', 'Previous image', 'Imagen anterior')} className="absolute left-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-white/90 text-slate-800 inline-flex items-center justify-center"><ChevronLeft size={16} aria-hidden /></button>}
        {pos < n - 1 && <button type="button" onClick={() => go(1)} aria-label={t('Imagem seguinte', 'Next image', 'Imagen siguiente')} className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-white/90 text-slate-800 inline-flex items-center justify-center"><ChevronRight size={16} aria-hidden /></button>}
      </div>
      <div className="flex gap-1.5 mt-2 overflow-x-auto scrollbar-hide">
        {order.map((i, k) => {
          const s = slides[i];
          return (
            <button key={i} type="button" onClick={() => setPos(k)} aria-label={slideLabel(k)} aria-current={k === pos ? 'true' : undefined}
              className={`relative flex-none w-12 aspect-[4/5] rounded-lg overflow-hidden border-2 ${k === pos ? 'border-brand-600' : 'border-transparent'} bg-slate-100 dark:bg-slate-800`}>
              {s.image ? <img src={s.image.imageUrl} alt="" className="w-full h-full object-cover" />
                : <span className="w-full h-full flex items-center justify-center text-slate-500">{s.status === 'working' ? <Loader2 size={12} className="animate-spin" aria-hidden /> : s.status === 'error' ? <AlertTriangle size={12} aria-hidden /> : k + 1}</span>}
              <span className="absolute top-0.5 left-0.5 rounded bg-black/60 text-white px-1 text-[10px]" aria-hidden>{k + 1}</span>
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-1.5 mt-2">
        <button type="button" onClick={() => { setOrder((o) => moveSlide(o, pos, -1)); go(-1); }} disabled={pos === 0} className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold disabled:opacity-40"><ChevronLeft size={12} aria-hidden /> {t('Mover', 'Move', 'Mover')}<span className="sr-only">{t(' para a esquerda', ' left', ' a la izquierda')}</span></button>
        <button type="button" onClick={() => { setOrder((o) => moveSlide(o, pos, 1)); go(1); }} disabled={pos >= n - 1} className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold disabled:opacity-40">{t('Mover', 'Move', 'Mover')}<span className="sr-only">{t(' para a direita', ' right', ' a la derecha')}</span> <ChevronRight size={12} aria-hidden /></button>
        <button type="button" onClick={() => redo(order[pos])} disabled={!current || current.status === 'working' || current.status === 'waiting' || left(current) <= 0}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold disabled:opacity-40">
          <RefreshCw size={12} aria-hidden /> {current?.status === 'error' ? t('Tentar outra vez', 'Try again', 'Intentar de nuevo') : t('Refazer', 'Redo', 'Rehacer')}
          {current && <span className="font-normal text-slate-500">({t(`${left(current)} restantes`, `${left(current)} left`, `${left(current)} restantes`)})</span>}
        </button>
        <button type="button" onClick={() => { setOrder((o) => removeSlide(o, pos)); setPos((p) => Math.max(0, Math.min(p, n - 2))); }} disabled={n <= 1}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold disabled:opacity-40"><Trash2 size={12} aria-hidden /> {t('Retirar', 'Remove', 'Quitar')}</button>
      </div>
      <p className="mt-1 text-[11px] text-slate-500">{t('Refazer e tentar outra vez não gastam gerações (até 3 vezes por imagem).', 'Redo and try again use no generations (up to 3 times per image).', 'Rehacer e intentar de nuevo no gastan generaciones (hasta 3 veces por imagen).')}</p>
      {current?.overlayText && (
        <p className="mt-2 text-[11px] text-slate-600 dark:text-slate-300"><strong>{t('Texto na imagem:', 'Text on the image:', 'Texto en la imagen:')}</strong> «{current.overlayText}»</p>
      )}
      <p className="mt-2 rounded-lg bg-amber-50 text-amber-800 px-2 py-1.5 text-[11px]">
        <AlertTriangle size={12} className="inline mr-1" aria-hidden />
        {t('A IA pode errar letras ou acentos no texto das imagens. Confira cada imagem antes de publicar; se houver um erro, use «Refazer».', 'The AI may get letters or accents wrong in the text on the images. Check each image before posting; if there is a mistake, use «Redo».', 'La IA puede equivocarse en letras o acentos del texto de las imágenes. Revise cada imagen antes de publicar; si hay un error, use «Rehacer».')}
      </p>
      {current && <p className="mt-2 text-[11px] text-slate-500 leading-snug"><strong>{t('Texto alternativo:', 'Alt text:', 'Texto alternativo:')}</strong> {current.image?.altText || current.description}</p>}
      <button type="button" onClick={download} disabled={zipping || doneCount === 0}
        className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-brand-600 text-brand-700 dark:text-brand-300 font-semibold hover:bg-brand-50 dark:hover:bg-brand-900/30 disabled:opacity-50">
        {zipping ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Download size={14} aria-hidden />} {t('Descarregar carrossel (ZIP)', 'Download carousel (ZIP)', 'Descargar carrusel (ZIP)')}
      </button>
      <p className="mt-1 text-[11px] text-slate-500">{t('Imagens numeradas pela ordem, o texto e o texto alternativo de cada imagem. No Instagram: «+» → «Publicação», escolha as imagens pela mesma ordem e cole o texto.', 'Images numbered in order, the text and the alt text of each image. On Instagram: «+» → «Post», pick the images in the same order and paste the text.', 'Imágenes numeradas por orden, el texto y el texto alternativo de cada imagen. En Instagram: «+» → «Publicación», elija las imágenes en el mismo orden y pegue el texto.')}</p>
    </div>
  );
};

export default SocialCarouselPanel;
