// RJ-16.1 «Transformar em post» (maqueta aprovada a 30/11/2026).
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@clerk/clerk-react';
import { Download, Loader2, X } from 'lucide-react';
import DialogPanel from './ui/DialogPanel';
import { buildAuthHeaders } from '../utils/api';
import { notifyError, notifySuccess } from '../utils/notify';
import { useLang, useT } from '../utils/i18n';
import { drawReviewCard } from '../utils/review-card';
import {
  REVIEW_POST_DEFAULT_NETWORKS, REVIEW_POST_NETWORK_KEYS, REVIEW_POST_NETWORKS, cardLogo, cardSignature, customerDisplayName, reviewQuote,
  type NameMode, type ReviewPostNetwork,
} from '../shared/review-post';
import { sofiaNavigate } from './SofiaChat';

export const SOCIAL_OPEN_KEY = 'rj-social-open';

type Review = { id: number; platform: string; author_name: string | null; rating: number | null; review_text: string | null; establishment_id?: number | null; establishment_name?: string | null };

const ReviewToPostModal: React.FC<{ review: Review; onClose: () => void }> = ({ review, onClose }) => {
  const t = useT();
  const lang = useLang();
  const { getToken } = useAuth();
  const [nameMode, setNameMode] = useState<NameMode>('initial');
  const [networks, setNetworks] = useState<ReviewPostNetwork[]>(REVIEW_POST_DEFAULT_NETWORKS);
  const [busy, setBusy] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [logo, setLogo] = useState<HTMLImageElement | null>(null);

  // Logótipo: imagem de perfil do módulo Social deste negócio (sem imagem, o cartão sai sem logótipo).
  // A promessa fica guardada: «Criar o post» espera por ela, para o cartão não sair sem logótipo.
  const logoReady = useRef<Promise<HTMLImageElement | null>>(Promise.resolve(null));
  useEffect(() => {
    let cancelled = false;
    logoReady.current = (async () => {
      try {
        const q = review.establishment_id ? `?establishmentId=${review.establishment_id}` : '';
        const res = await fetch(`/api/social/profile${q}`, { headers: await buildAuthHeaders({ getToken }) });
        const src = cardLogo((await res.json().catch(() => ({})))?.effective?.avatar);
        if (!res.ok || !src) return null;
        const img = new Image();
        await new Promise<void>((ok, fail) => { img.onload = () => ok(); img.onerror = () => fail(new Error('logo')); img.src = src; });
        if (!cancelled) setLogo(img);
        return img;
      } catch { return null; /* sem logótipo */ }
    })();
    return () => { cancelled = true; };
  }, [review.establishment_id, getToken]);

  const name = customerDisplayName(review.author_name, nameMode);
  const quote = useMemo(() => reviewQuote(review.review_text), [review.review_text]);
  const signature = cardSignature({ name, platform: review.platform, business: review.establishment_name, lang });
  const networkLabel = (k: ReviewPostNetwork) => (k === 'google_business' ? t('Perfil da Empresa no Google', 'Google Business Profile', 'Perfil de Empresa en Google') : REVIEW_POST_NETWORKS[k].label);

  useEffect(() => {
    if (!canvas.current) return;
    const font = getComputedStyle(document.body).fontFamily || 'system-ui, sans-serif';
    drawReviewCard(canvas.current, { rating: Number(review.rating) || 5, quote, signature, logo }, font);
  }, [quote, signature, review.rating, logo]);

  const toggle = (k: ReviewPostNetwork) => setNetworks((cur) => (cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k]));

  const download = () => {
    canvas.current?.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `avaliacao-${review.id}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }, 'image/png');
  };

  const create = async () => {
    if (!networks.length) return notifyError(t('Escolha pelo menos uma rede.', 'Choose at least one network.', 'Elija al menos una red.'));
    setBusy(true);
    try {
      const language = lang === 'pt' ? 'pt-PT' : lang;
      const res = await fetch('/api/social/from-review', {
        method: 'POST', headers: await buildAuthHeaders({ getToken }),
        body: JSON.stringify({ reviewId: review.id, nameMode, networks, language }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message || t('Não foi possível criar o post.', 'Could not create the post.', 'No se pudo crear el post.'));
      try { sessionStorage.setItem(SOCIAL_OPEN_KEY, JSON.stringify(data)); } catch { /* sem armazenamento: abre a lista */ }
      // Desenha o cartão com o logótipo já carregado antes de o descarregar.
      const readyLogo = await logoReady.current;
      if (canvas.current) drawReviewCard(canvas.current, { rating: Number(review.rating) || 5, quote, signature, logo: readyLogo }, getComputedStyle(document.body).fontFamily || 'system-ui, sans-serif');
      download();
      notifySuccess(t('Imagem descarregada. Os textos abriram em Redes sociais.', 'Image downloaded. The texts opened in Social media.', 'Imagen descargada. Los textos se abrieron en Redes sociales.'));
      onClose();
      sofiaNavigate('app', 'social');
    } catch (e: any) {
      notifyError(e?.message);
    } finally { setBusy(false); }
  };

  const pill = (active: boolean) => `px-3 py-1.5 rounded-full text-xs border ${active ? 'bg-brand-600 border-brand-600 text-white' : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
      <DialogPanel onClose={onClose} labelledBy="dlg-review-post" className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between">
          <h2 id="dlg-review-post" className="text-lg font-bold text-slate-900 dark:text-white">{t('Transformar em post', 'Turn into a post', 'Convertir en post')}</h2>
          <button type="button" onClick={onClose} aria-label={t('Fechar', 'Close', 'Cerrar')} className="text-slate-500 hover:text-slate-600"><X size={20} /></button>
        </div>

        <fieldset>
          <legend className="text-xs text-slate-500 mb-1.5">{t('Nome do cliente no post', 'Customer name in the post', 'Nombre del cliente en el post')}</legend>
          <div className="flex flex-wrap gap-1.5">
            {([['initial', customerDisplayName(review.author_name, 'initial') || t('Primeiro nome e inicial', 'First name and initial', 'Nombre e inicial')], ['none', t('Sem nome', 'No name', 'Sin nombre')], ['full', t('Nome completo', 'Full name', 'Nombre completo')]] as const).map(([k, label]) => (
              <button key={k} type="button" aria-pressed={nameMode === k} onClick={() => setNameMode(k)} className={pill(nameMode === k)}>{label}</button>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="text-xs text-slate-500 mb-1.5">{t('Redes', 'Networks', 'Redes')}</legend>
          <div className="flex flex-wrap gap-1.5">
            {REVIEW_POST_NETWORK_KEYS.map((k) => (
              <button key={k} type="button" aria-pressed={networks.includes(k)} onClick={() => toggle(k)} className={pill(networks.includes(k))}>{networkLabel(k)}</button>
            ))}
          </div>
        </fieldset>

        <div className="grid sm:grid-cols-[240px_1fr] gap-4 items-start">
          <canvas ref={canvas} className="w-full max-w-[240px] aspect-square rounded-xl" role="img" aria-label={`${'★'.repeat(Number(review.rating) || 0)} “${quote}” ${signature}`} />
          <div className="text-xs text-slate-500 space-y-2">
            <p>{t('Imagem com as estrelas e a frase da avaliação, sem gastar gerações. O texto do post é escrito no tom do perfil, com as hashtags do perfil (1 geração).', 'An image with the stars and the review quote, at no generation cost. The post text is written in the profile tone, with the profile hashtags (1 generation).', 'Imagen con las estrellas y la frase de la reseña, sin gastar generaciones. El texto del post se escribe en el tono del perfil, con sus hashtags (1 generación).')}</p>
            <button type="button" onClick={download} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-brand-600 text-brand-700 dark:text-brand-300 text-xs font-semibold"><Download size={14} aria-hidden /> {t('Descarregar imagem', 'Download image', 'Descargar imagen')}</button>
          </div>
        </div>

        <p className="rounded-lg border border-red-200 bg-red-50 text-red-800 px-3 py-2 text-xs">
          {t('Ao publicar a avaliação de um cliente, use só o primeiro nome e a inicial, a não ser que o cliente concorde. Confirme que a avaliação é pública na plataforma.', 'When posting a customer review, use only the first name and initial unless the customer agrees. Make sure the review is public on the platform.', 'Al publicar la reseña de un cliente, use solo el nombre y la inicial salvo que el cliente esté de acuerdo. Confirme que la reseña es pública en la plataforma.')}
        </p>

        <div className="flex gap-2">
          <button type="button" onClick={create} disabled={busy || !networks.length} className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 disabled:opacity-50">
            {busy && <Loader2 size={14} className="animate-spin" aria-hidden />} {t('Criar o post · 1 geração', 'Create the post · 1 generation', 'Crear el post · 1 generación')}
          </button>
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border border-brand-600 text-brand-700 dark:text-brand-300 text-sm font-semibold">{t('Cancelar', 'Cancel', 'Cancelar')}</button>
        </div>
      </DialogPanel>
    </div>
  );
};

export default ReviewToPostModal;
