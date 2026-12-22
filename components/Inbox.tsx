import React, { useState, useEffect, useCallback, useRef, useSyncExternalStore } from 'react';
import { Inbox as InboxIcon, Plus, RefreshCw, AlertCircle, AlertTriangle, CheckCircle, ExternalLink, Send, X, Star, ArrowLeft } from 'lucide-react';
import { AiMark as Sparkles } from './Logo';
import { translations, Language } from '../utils/translations';
import { useAuth, useUser } from '@clerk/clerk-react';
import { ReviewData, Platform, Tone, Language as LanguageEnum } from '../types';
import { toReviewLanguage } from '../shared/review-languages';
import ResponseCard from './ResponseCard';
import { useResponseActions } from '../hooks/useResponseActions';
import { buildAuthHeaders } from '../utils/api';
import { notifyError, notifySuccess, toast } from '../utils/notify';
import { publishAfterDelay, waitingPublishes } from '../utils/publish-delay';
import { publishModeFor, assistedUrlFor } from '../shared/publish-modes';
import { useGenerateResponse } from '../services/geminiService';
import ReviewToPostModal from './ReviewToPostModal';
import { canTurnIntoPost } from '../shared/review-post';
import { pick } from '../utils/i18n-core';
import { createLatestGuard } from '../shared/latest-request';
import { plataformaParaRetirar, NOME_PLATAFORMA } from '../shared/retirar-resposta';
import DialogPanel from './ui/DialogPanel';
import { recuperarFoco } from '../utils/teclado';

interface InboxProps {
  lang: Language;
  establishmentId?: number | null;
  /** Avaliação a abrir logo (vinda de Plataformas). Mostra só essa até carregar em «Todas as avaliações». */
  openReviewId?: number | null;
  onOpenReviewHandled?: () => void;
}

interface InboxFilters {
  status?: 'pending' | 'responded';
  platform?: string;
  rating?: number;
  /** RJ-16.2: avaliações ou comentários das redes sociais. */
  kind?: 'avaliacao' | 'comentario';
}

const PAGE_SIZE = 25;

interface InboxItem {
  id: number;
  platform: string;
  external_id: string | null;
  author_name: string | null;
  rating: number | null;
  review_text: string | null;
  language: string | null;
  sentiment: string | null;
  keywords?: string[] | null;
  review_date: string | null;
  external_response_text: string | null;
  external_response_at: string | null;
  created_at: string;
  response_id: number | null;
  response_text: string | null;
  is_published: boolean | null;
  published_at: string | null;
  approval_status: string | null;
  attempts_count?: number | null;
  response_tone: string | null;
  response_language: string | null;
  establishment_id?: number | null;
  /** RJ-16.2: «comentario» = comentário numa publicação do Instagram ou do Facebook. */
  kind?: 'avaliacao' | 'comentario' | null;
  post_context?: { id: string; text: string; permalink: string | null; date: string | null } | null;
  establishment_name?: string | null;
}

interface InboxResponse {
  items: InboxItem[];
  page: number;
  pageSize: number;
  total: number;
}

function stars(n: number | null): string {
  const k = Math.max(0, Math.min(5, n ?? 0));
  return '★'.repeat(k) + '☆'.repeat(5 - k);
}

// O leitor de ecrã lia «estrela preta, estrela preta…»: as estrelas são só para ver, e lê-se «4 de 5 estrelas».
function Estrelas({ n, lang }: { n: number | null; lang: Language }) {
  const k = Math.max(0, Math.min(5, n ?? 0));
  // Uma recomendação do Facebook não tem estrelas: não é «0 de 5».
  const lido = k === 0 ? pick(lang, 'Sem classificação', 'No rating', 'Sin valoración') : pick(lang, `${k} de 5 estrelas`, `${k} out of 5 stars`, `${k} de 5 estrellas`);
  return (
    <>
      <span aria-hidden="true">{stars(n)}</span>
      <span className="sr-only">{lido}</span>
    </>
  );
}

const PLATFORM_LABELS: Record<string, string> = {
  google: 'Google',
  tripadvisor: 'TripAdvisor',
  booking: 'Booking.com',
  facebook: 'Facebook',
  instagram: 'Instagram',
};

// Etiqueta «Comentário · Instagram/Facebook» (maqueta RJ-16.2). Cores fixas: o tema troca o azul pelo petróleo.
const COMENTARIO_COR: Record<string, string> = {
  instagram: 'bg-[#fce7f3] text-[#9d174d] dark:bg-[#9d174d]/40 dark:text-[#fce7f3]',
  facebook: 'bg-[#dbeafe] text-[#1e3a8a] dark:bg-[#1e3a8a]/50 dark:text-[#dbeafe]',
};

function platformLabel(p: string): string {
  return PLATFORM_LABELS[p] ?? p;
}

function formatDate(s: string, lang: Language): string {
  const locale = lang === 'en' ? 'en-GB' : lang === 'es' ? 'es-ES' : 'pt-PT';
  try {
    return new Date(s).toLocaleDateString(locale);
  } catch {
    return s;
  }
}

// F18: Platform/Tone/Language mapping from backend strings — add real validation when sync extracts these systematically
function inboxItemToReviewData(
  item: InboxItem,
  anonymousLabel: string,
): ReviewData {
  return {
    id: String(item.id),
    establishmentId: undefined,
    platform: (item.platform as unknown as Platform) ?? Platform.GOOGLE,
    customerName: item.author_name ?? anonymousLabel,
    rating: item.rating ?? 0,
    reviewText: item.review_text ?? '',
    tone: (item.response_tone as unknown as Tone) ?? Tone.PROFESSIONAL,
    language: mapLanguage(item.response_language),
    generatedResponse: item.response_text ?? undefined,
    sentiment: (item.sentiment as 'Positive' | 'Neutral' | 'Negative' | undefined) ?? undefined,
    keywords: Array.isArray(item.keywords) ? item.keywords : [],
    createdAt: new Date(item.created_at),
    responseId: item.response_id ?? undefined,
    approvalStatus: (item.approval_status as 'pending' | 'approved' | 'edited' | 'discarded' | undefined) ?? undefined,
    // Antes estava fixo em 1: o botão mostrava sempre "Refazer (1/3)".
    attemptsCount: Number(item.attempts_count) || 1,
  };
}

function mapLanguage(lang: string | null): LanguageEnum {
  // RJ-13.4: códigos pt, en, es, fr, de (antes "de" caía em português).
  const BY_CODE = { pt: LanguageEnum.PT, en: LanguageEnum.EN, es: LanguageEnum.ES, fr: LanguageEnum.FR, de: LanguageEnum.DE } as const;
  const code = toReviewLanguage(lang);
  return code ? BY_CODE[code] : LanguageEnum.PT;
}

// Atualiza a Caixa de entrada que estiver à vista quando uma publicação acaba: até 30 s depois do clique, a pessoa pode ter
// trocado de negócio ou saído e voltado, e a do clique já não serve.
let refreshOpenInbox: (() => Promise<void>) | null = null;

const Inbox: React.FC<InboxProps> = ({ lang, establishmentId, openReviewId = null, onOpenReviewHandled }) => {
  const t = translations[lang].app.inbox;
  const [filters, setFilters] = useState<InboxFilters>({});
  const [page, setPage] = useState(1);
  const [selectedReviewId, setSelectedReviewId] = useState<number | null>(openReviewId);
  // Enquanto houver uma avaliação pedida de fora, a lista mostra só essa (pode não estar na página 1).
  const [focusReviewId, setFocusReviewId] = useState<number | null>(openReviewId);
  // Negócio em que a avaliação pedida foi aberta: trocar de negócio depois disso desliga o foco
  // (senão a caixa pedia o novo negócio e a avaliação antiga ao mesmo tempo e ficava vazia).
  const focusEstablishmentRef = useRef(establishmentId);
  useEffect(() => {
    if (openReviewId) {
      focusEstablishmentRef.current = establishmentId;
      setFocusReviewId(openReviewId);
      setSelectedReviewId(openReviewId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openReviewId]);
  const [postFrom, setPostFrom] = useState<InboxItem | null>(null);

  const { getToken } = useAuth();
  const { user } = useUser();
  const clerkUserId = user?.id;
  const [items, setItems] = useState<InboxItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const inboxRequests = useRef(createLatestGuard());
  const fetchInbox = useCallback(async () => {
    const requestId = inboxRequests.current.start();
    setLoading(true);
    try {
      const url = new URL('/api/inbox', window.location.origin);
      url.searchParams.set('page', String(page));
      url.searchParams.set('pageSize', String(PAGE_SIZE));
      if (filters.status) url.searchParams.set('status', filters.status);
      if (filters.platform) url.searchParams.set('platform', filters.platform);
      if (filters.rating) url.searchParams.set('rating', String(filters.rating));
      if (filters.kind) url.searchParams.set('kind', filters.kind);
      if (establishmentId) url.searchParams.set('establishmentId', String(establishmentId));
      if (focusReviewId) url.searchParams.set('reviewId', String(focusReviewId));

      const token = await getToken();
      const res = await fetch(url.toString(), {
        headers: { Authorization: `Bearer ${token ?? ''}` },
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data: InboxResponse = await res.json();
      // Um pedido mais recente (outro filtro, outra avaliação) já está a caminho: ignorar este.
      if (!inboxRequests.current.isLatest(requestId)) return;
      setItems(data.items);
      setTotal(data.total);
      setError(null);
    } catch (e) {
      if (!inboxRequests.current.isLatest(requestId)) return;
      console.error('fetchInbox failed:', e);
      setError(t.errorLoading);
      setItems([]);
      setTotal(0);
    } finally {
      if (inboxRequests.current.isLatest(requestId)) setLoading(false);
    }
  }, [page, filters.status, filters.platform, filters.rating, filters.kind, establishmentId, focusReviewId, getToken, t.errorLoading]);

  const {
    accept,
    discard,
    regenerate,
    isWorking: isActionWorking,
  } = useResponseActions({ onSuccess: fetchInbox });

  const [isPublishing, setIsPublishing] = useState(false);
  // Retirar uma resposta publicada no Google/Facebook (maqueta aprovada a 15/12/2026).
  const [confirmUnpublish, setConfirmUnpublish] = useState(false);
  const [isUnpublishing, setIsUnpublishing] = useState(false);
  const waiting = useSyncExternalStore(waitingPublishes.subscribe, waitingPublishes.get);
  useEffect(() => {
    refreshOpenInbox = fetchInbox;
    return () => { refreshOpenInbox = null; };
  }, [fetchInbox]);

  const generate = useGenerateResponse();
  const [isGenerating, setIsGenerating] = useState(false);

  // Manual review drawer state
  const [isManualOpen, setIsManualOpen] = useState(false);
  const [manualPlatform, setManualPlatform] = useState<string>('');
  const [manualAuthorName, setManualAuthorName] = useState('');
  const [manualRating, setManualRating] = useState<number>(0);
  const [manualReviewText, setManualReviewText] = useState('');
  const [manualReviewDate, setManualReviewDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [manualExternalText, setManualExternalText] = useState('');
  const [manualExternalDate, setManualExternalDate] = useState('');
  const [manualError, setManualError] = useState<string | null>(null);
  const [isSubmittingManual, setIsSubmittingManual] = useState(false);

  const resetManualForm = useCallback(() => {
    setManualPlatform('');
    setManualAuthorName('');
    setManualRating(0);
    setManualReviewText('');
    setManualReviewDate(new Date().toISOString().slice(0, 10));
    setManualExternalText('');
    setManualExternalDate('');
    setManualError(null);
  }, []);

  const closeManualDrawer = useCallback(() => {
    setIsManualOpen(false);
    resetManualForm();
  }, [resetManualForm]);

  // Fechos pedidos pela pessoa (Escape, fundo, X): não durante o envio, senão o erro do servidor
  // chegava com a gaveta fechada e só aparecia mais tarde, num formulário vazio (revisão do #172).
  const fecharGavetaManual = useCallback(() => {
    if (isSubmittingManual) return;
    closeManualDrawer();
  }, [isSubmittingManual, closeManualDrawer]);

  const validateManualForm = useCallback((): string | null => {
    const allowed = ['google', 'booking', 'tripadvisor', 'facebook', 'instagram'];
    if (!manualPlatform || !allowed.includes(manualPlatform)) {
      return t.errPlatform;
    }
    if (!manualReviewText.trim()) {
      return t.errReviewText;
    }
    if (manualReviewText.length > 5000) {
      return t.errReviewLong;
    }
    if (!Number.isInteger(manualRating) || manualRating < 1 || manualRating > 5) {
      return t.errRating;
    }
    if (manualExternalText.trim().length > 5000) {
      return t.errExtLong;
    }
    return null;
  }, [manualPlatform, manualReviewText, manualRating, manualExternalText, t]);

  const handleManualSubmit = useCallback(
    async (e?: React.FormEvent) => {
      if (e) e.preventDefault();
      const err = validateManualForm();
      if (err) {
        setManualError(err);
        return;
      }
      setManualError(null);
      setIsSubmittingManual(true);
      try {
        const headers = await buildAuthHeaders({ getToken });
        const body: Record<string, unknown> = {
          platform: manualPlatform,
          rating: manualRating,
          reviewText: manualReviewText,
          reviewDate: manualReviewDate,
        };
        if (manualAuthorName.trim()) body.authorName = manualAuthorName.trim();
        if (establishmentId) body.establishmentId = establishmentId;
        if (manualExternalText.trim()) {
          body.externalResponseText = manualExternalText.trim();
          if (manualExternalDate) body.externalResponseAt = manualExternalDate;
        }
        const res = await fetch('/api/inbox/manual', {
          method: 'POST',
          headers,
          credentials: 'include',
          body: JSON.stringify(body),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          setManualError(json?.message || t.errCreateFail);
          return;
        }
        const created = json?.review;
        closeManualDrawer();
        await fetchInbox();
        if (created?.id) setSelectedReviewId(created.id);
      } catch (err: any) {
        console.error('Manual submit error:', err);
        setManualError(err?.message || t.errUnexpected);
      } finally {
        setIsSubmittingManual(false);
      }
    },
    [
      validateManualForm,
      getToken,
      manualPlatform,
      manualRating,
      manualReviewText,
      manualReviewDate,
      manualAuthorName,
      manualExternalText,
      manualExternalDate,
      establishmentId,
      closeManualDrawer,
      fetchInbox,
      t,
    ],
  );

  // Escape da gaveta: tratado pelo DialogPanel (também com o foco perdido no body); o ouvinte em window
  // antigo fechava-a mesmo por baixo de outra janela, como a dos Termos (revisão do #175).

  // Expired platforms banner state
  const [expiredPlatforms, setExpiredPlatforms] = useState<string[]>([]);
  const [reconnectingPlatform, setReconnectingPlatform] = useState<string | null>(null);

  useEffect(() => {
    if (!clerkUserId) return;
    let cancelled = false;
    (async () => {
      try {
        const url = `/api/platforms/status?establishmentId=${establishmentId ?? ''}`;
        const headers = await buildAuthHeaders({ getToken });
        const res = await fetch(url, { headers, credentials: 'include' });
        if (!res.ok) {
          console.error('[F8] /api/platforms/status returned', res.status);
          return;
        }
        const data = await res.json();
        if (cancelled) return;
        const expired: string[] = [];
        for (const [platform, info] of Object.entries(data || {})) {
          if ((info as any)?.status === 'expired') expired.push(platform);
        }
        setExpiredPlatforms(expired);
      } catch (err) {
        console.error('[F8] fetch platforms/status failed:', err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [clerkUserId, establishmentId, getToken]);

  const handleReconnect = useCallback(
    async (platform: string) => {
      setReconnectingPlatform(platform);
      try {
        const headers = await buildAuthHeaders({ getToken });
        const res = await fetch(`/api/platforms/connect/${platform}`, {
          method: 'POST',
          headers,
          credentials: 'include',
          body: JSON.stringify({ establishmentId }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data?.oauthUrl) {
          window.location.href = data.oauthUrl;
          return;
        }
        console.error('[F8] reconnect failed:', data);
        setReconnectingPlatform(null);
      } catch (err) {
        console.error('[F8] reconnect error:', err);
        setReconnectingPlatform(null);
      }
    },
    [getToken, clerkUserId, establishmentId],
  );

  const platformLabel = (p: string): string => {
    const labels: Record<string, string> = {
      google: 'Google',
      booking: 'Booking.com',
      tripadvisor: 'TripAdvisor',
      facebook: 'Facebook',
      instagram: 'Instagram',
    };
    return labels[p] ?? p;
  };

  const selectedItem = items.find((it) => it.id === selectedReviewId) ?? null;

  // No telemóvel e no tablet (até 1023 px) a avaliação aberta toma o lugar da lista, e o botão com o foco desaparece: o foco passa para o
  // nome do cliente. No computador a lista fica à vista e o foco não sai dela.
  const abrirAvaliacao = (id: number) => {
    setSelectedReviewId(id);
    recuperarFoco('rj-avaliacao-titulo');
  };

  // «Todas as avaliações»: fecha a avaliação aberta e, se veio de Plataformas, volta à lista completa.
  const showAllReviews = () => {
    if (selectedReviewId) recuperarFoco(`rj-avaliacao-${selectedReviewId}`);
    setSelectedReviewId(null);
    if (focusReviewId) {
      setFocusReviewId(null);
      onOpenReviewHandled?.();
    }
  };

  useEffect(() => {
    if (focusReviewId && establishmentId !== focusEstablishmentRef.current) {
      setFocusReviewId(null);
      setSelectedReviewId(null);
      onOpenReviewHandled?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [establishmentId]);

  // `ready`: cabeçalhos já preparados, quando a pessoa está a sair da página e o pedido tem de sair sem esperar.
  const executePublish = useCallback(async (reviewId: number, responseId: number, ready: Record<string, string> | null = null) => {
    try {
      const send = (headers: Record<string, string>) => fetch(`/api/inbox/${reviewId}/publish`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ responseId }),
        keepalive: true, // o browser acaba o pedido mesmo que a página feche
      });
      const res = await (ready ? send(ready) : buildAuthHeaders({ getToken }).then(send));
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        notifyError(err.message || t.publishFailed);
        if (res.status !== 409) return; // 409: já havia resposta na plataforma, que passa a aparecer aqui
      }
      await refreshOpenInbox?.();
    } catch (e) {
      console.error('executePublish failed:', e);
      notifyError(t.publishFailed);
    } finally {
      waitingPublishes.remove(reviewId);
    }
  }, [getToken, t]);

  const executeUnpublish = useCallback(async () => {
    if (!selectedItem?.response_id) return;
    const plat = plataformaParaRetirar(selectedItem);
    const nome = plat ? NOME_PLATAFORMA[plat] : '';
    setIsUnpublishing(true);
    try {
      const headers = await buildAuthHeaders({ getToken });
      const res = await fetch(`/api/inbox/${selectedItem.id}/unpublish`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ responseId: selectedItem.response_id }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        notifyError(err.message || pick(lang, 'Não foi possível retirar a resposta.', 'Could not remove the reply.', 'No se pudo retirar la respuesta.'));
        if (res.status === 409) { setConfirmUnpublish(false); await fetchInbox(); } // o dono mudou-a no Google: mostra a versão de lá
        return;
      }
      // Atualiza só esta avaliação: com o filtro «Respondidas», voltar a pedir a lista tirava-a do
      // ecrã e a pessoa não via o estado «Aprovada» nem o «Publicar» (revisão do #166).
      const id = selectedItem.id;
      setItems((prev) => prev.map((it) => (it.id === id ? { ...it, is_published: false, published_at: null } : it)));
      setConfirmUnpublish(false);
      notifySuccess(pick(lang, `Resposta retirada do ${nome}.`, `Reply removed from ${nome}.`, `Respuesta retirada de ${nome}.`));
      // O botão «Retirar» desaparece: o foco passa para o «Publicar» que o substitui (antes caía no <body>).
      requestAnimationFrame(() => document.getElementById('rj-publish-btn')?.focus());
    } catch (e) {
      console.error('executeUnpublish failed:', e);
      notifyError(pick(lang, 'Não foi possível retirar a resposta.', 'Could not remove the reply.', 'No se pudo retirar la respuesta.'));
    } finally {
      setIsUnpublishing(false);
    }
  }, [selectedItem, getToken, fetchInbox, lang]);

  // RJ-4.7: TripAdvisor, Booking e reviews adicionadas à mão — copiar, abrir a plataforma e marcar.
  const handleAssistedCopy = useCallback(async () => {
    if (!selectedItem) return;
    try {
      await navigator.clipboard.writeText(selectedItem.response_text ?? '');
      notifySuccess(t.copiedOpened);
    } catch {
      notifyError(t.copyFailed);
    }
    window.open(assistedUrlFor(selectedItem.platform), '_blank', 'noopener,noreferrer');
  }, [selectedItem, t]);

  const handleMarkPublished = useCallback(async () => {
    if (!selectedItem || !selectedItem.response_id) return;
    setIsPublishing(true);
    try {
      const headers = await buildAuthHeaders({ getToken });
      const res = await fetch(`/api/inbox/${selectedItem.id}/publish`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ responseId: selectedItem.response_id, manual: true }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        notifyError(err.message || t.publishFailed);
        return;
      }
      await fetchInbox();
    } catch (e) {
      console.error('markPublished failed:', e);
      notifyError(t.publishFailed);
    } finally {
      setIsPublishing(false);
    }
  }, [selectedItem, getToken, fetchInbox, t]);

  // Sincronizar as avaliações do Google sem sair da Caixa de entrada.
  const [isSyncing, setIsSyncing] = useState(false);
  const handleSyncGoogle = useCallback(async () => {
    setIsSyncing(true);
    try {
      const headers = await buildAuthHeaders({ getToken });
      const res = await fetch(`/api/platforms/sync/google?establishmentId=${establishmentId ?? ''}`, { headers });
      const body = await res.json().catch(() => ({}));
      if (res.status === 404) { notifyError(t.syncNotConnected); return; }
      if (!res.ok) { notifyError(body?.error || t.syncFailed); return; }
      notifySuccess(t.syncDone.replace('{n}', String(body?.imported ?? 0)));
      await fetchInbox();
    } catch {
      notifyError(t.syncFailed);
    } finally {
      setIsSyncing(false);
    }
  }, [getToken, establishmentId, fetchInbox, t]);

  const handlePublish = useCallback(() => {
    if (!selectedItem || !selectedItem.response_id) return;
    const reviewId = selectedItem.id;
    const responseId = selectedItem.response_id;
    // Publicar outra a seguir não desiste da anterior: essa sai já.
    waiting.forEach((p) => p.now());

    let toastId: string | number | undefined;
    const envio = publishAfterDelay({
      delayMs: 30_000,
      prepare: () => buildAuthHeaders({ getToken }),
      send: (ready) => { toast.dismiss(toastId); executePublish(reviewId, responseId, ready); },
    });
    toastId = toast(t.publishPending, {
      duration: 30_000,
      action: {
        label: t.publishUndo,
        onClick: () => {
          envio.cancel();
          waitingPublishes.remove(reviewId);
        },
      },
    });
    waitingPublishes.add(reviewId, envio);
  }, [selectedItem, waiting, executePublish, getToken, t]);

  const handleGenerateForReview = async () => {
    if (!selectedItem) return;
    setIsGenerating(true);
    try {
      const reviewData = inboxItemToReviewData(selectedItem, t.anonymous);
      await generate(reviewData, undefined, selectedItem.id);
      await fetchInbox();
      recuperarFoco('rj-resposta');
    } catch (e) {
      console.error('handleGenerateForReview failed:', e);
      const msg = e instanceof Error ? e.message : t.generateFailed;
      notifyError(msg || t.generateFailed);
    } finally {
      setIsGenerating(false);
    }
  };

  useEffect(() => {
    fetchInbox();
  }, [fetchInbox]);

  // Reset page quando filtros mudam
  useEffect(() => {
    setPage(1);
  }, [filters.status, filters.platform, filters.rating, filters.kind]);

  return (
    <div className="flex flex-col h-full gap-6">
      {/* Expired platforms banner */}
      {expiredPlatforms.length > 0 && (
        <div className="space-y-2">
          {expiredPlatforms.map((p) => (
            <div
              key={p}
              role="alert"
              className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900"
            >
              <AlertTriangle className="h-5 w-5 flex-shrink-0 mt-0.5" aria-hidden="true" />
              <div className="flex-1">
                <p className="font-medium text-sm">{t.expiredBannerTitle}</p>
                <p className="text-sm mt-1">
                  {t.expiredBannerBody.replace('{platform}', platformLabel(p))}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleReconnect(p)}
                disabled={reconnectingPlatform === p}
                aria-label={t.reconnectCta.replace('{platform}', platformLabel(p))}
                aria-busy={reconnectingPlatform === p}
                className="flex-shrink-0 rounded-md bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-700 disabled:opacity-50"
              >
                {reconnectingPlatform === p
                  ? '...'
                  : t.reconnectCta.replace('{platform}', platformLabel(p))}
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <InboxIcon size={24} className="text-brand-600" />
          <h1 className="text-2xl font-bold">{t.title}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleSyncGoogle}
            disabled={isSyncing}
            className="flex items-center gap-2 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 px-4 py-2 rounded-lg text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 transition-colors"
          >
            <RefreshCw size={16} className={isSyncing ? 'animate-spin' : ''} />
            {isSyncing ? t.syncing : t.syncGoogle}
          </button>
          <button
            onClick={() => { setManualError(null); setIsManualOpen(true); }}
            className="flex items-center gap-2 bg-brand-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-brand-700 transition-colors"
          >
            <Plus size={16} />
            {t.newManual}
          </button>
        </div>
      </div>

      {/* Body: 2-col layout */}
      <div className="flex gap-6 flex-1 min-h-0">

        {/* Left column: filters + list. No telemóvel e no tablet (até 1023 px) mostra a lista OU a avaliação escolhida. */}
        <div className={`w-full lg:w-80 flex-shrink-0 flex-col gap-3 ${selectedItem ? 'hidden lg:flex' : 'flex'}`}>

          {focusReviewId && (
            <button
              type="button"
              onClick={showAllReviews}
              className="flex items-center gap-1 text-sm font-medium text-brand-600"
            >
              <ArrowLeft size={16} aria-hidden /> {pick(lang, 'Ver todas as avaliações', 'See all reviews', 'Ver todas las reseñas')}
            </button>
          )}

          {/* Filters */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
            <select
              aria-label={pick(lang, 'Estado', 'Status', 'Estado')}
              value={filters.status ?? ''}
              onChange={(e) =>
                setFilters((f) => ({
                  ...f,
                  status: (e.target.value as InboxFilters['status']) || undefined,
                }))
              }
              className="w-full text-sm border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300"
            >
              <option value="">{t.filterAllStatuses}</option>
              <option value="pending">{t.filterPending}</option>
              <option value="responded">{t.filterResponded}</option>
            </select>

            {/* RJ-16.2 (maqueta de 21/12/2026): avaliações e comentários das redes sociais juntos. */}
            <select
              aria-label={pick(lang, 'Tipo', 'Type', 'Tipo')}
              value={filters.kind ?? ''}
              onChange={(e) => setFilters((f) => ({ ...f, kind: (e.target.value as InboxFilters['kind']) || undefined }))}
              className="w-full text-sm border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300"
            >
              <option value="">{pick(lang, 'Tipo: todos', 'Type: all', 'Tipo: todos')}</option>
              <option value="avaliacao">{pick(lang, 'Avaliações', 'Reviews', 'Reseñas')}</option>
              <option value="comentario">{pick(lang, 'Comentários', 'Comments', 'Comentarios')}</option>
            </select>

            <select
              aria-label={pick(lang, 'Plataforma', 'Platform', 'Plataforma')}
              value={filters.platform ?? ''}
              onChange={(e) =>
                setFilters((f) => ({ ...f, platform: e.target.value || undefined }))
              }
              className="w-full text-sm border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300"
            >
              <option value="">{t.filterAllPlatforms}</option>
              <option value="google">Google</option>
              <option value="tripadvisor">TripAdvisor</option>
              <option value="booking">Booking.com</option>
              <option value="facebook">Facebook</option>
              <option value="instagram">Instagram</option>
            </select>

            <select
              aria-label={pick(lang, 'Classificação', 'Rating', 'Valoración')}
              value={filters.rating ?? ''}
              onChange={(e) =>
                setFilters((f) => ({
                  ...f,
                  rating: e.target.value ? Number(e.target.value) : undefined,
                }))
              }
              className="w-full text-sm border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300"
            >
              <option value="">{t.filterAllRatings}</option>
              {[5, 4, 3, 2, 1].map((r) => (
                <option key={r} value={r}>
                  {'★'.repeat(r)}{'☆'.repeat(5 - r)} ({r})
                </option>
              ))}
            </select>
          </div>

          {/* Resultado dos filtros, dito pelo leitor de ecrã (WCAG 4.1.3). */}
          <p role="status" className="sr-only">
            {loading || error ? '' : total === 1 ? pick(lang, '1 resultado', '1 result', '1 resultado') : pick(lang, `${total} resultados`, `${total} results`, `${total} resultados`)}
          </p>

          {/* Lista de reviews */}
          <div className="space-y-3 flex-1 overflow-y-auto">
            {loading && items.length === 0 && (
              Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 animate-pulse"
                >
                  <div className="flex items-center gap-2 mb-2">
                    <div className="h-3 bg-gray-100 dark:bg-slate-700 rounded-full w-16" />
                    <div className="h-3 bg-gray-100 dark:bg-slate-700 rounded-full w-10" />
                  </div>
                  <div className="h-3 bg-gray-100 dark:bg-slate-700 rounded w-3/4 mb-2" />
                  <div className="h-2 bg-gray-100 dark:bg-slate-700 rounded w-full mb-1" />
                  <div className="h-2 bg-gray-100 dark:bg-slate-700 rounded w-2/3" />
                </div>
              ))
            )}

            {error && (
              <div role="alert" className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl p-4 text-center">
                <AlertCircle size={32} className="mx-auto mb-2 text-red-500" />
                <p className="text-sm text-red-700 dark:text-red-400 mb-3">{t.errorLoading}</p>
                <button
                  onClick={fetchInbox}
                  className="text-sm font-medium text-red-700 dark:text-red-400 hover:underline"
                >
                  {t.retry}
                </button>
              </div>
            )}

            {!loading && !error && items.length === 0 && (
              <div className="text-center py-12 text-slate-500">
                <InboxIcon size={48} className="mx-auto mb-3 opacity-20" />
                <p className="text-sm">{t.empty}</p>
              </div>
            )}

            {!error && items.length > 0 && items.map((item) => (
              <button
                key={item.id}
                id={`rj-avaliacao-${item.id}`}
                aria-current={selectedReviewId === item.id ? 'true' : undefined}
                onClick={() => abrirAvaliacao(item.id)}
                className={`w-full text-left bg-white dark:bg-slate-900 border rounded-xl p-4 transition-colors ${
                  selectedReviewId === item.id
                    ? 'border-brand-500 bg-brand-50 dark:bg-brand-900/20'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5 text-xs text-slate-500">
                  {item.kind === 'comentario'
                    ? <span className={`rounded-full px-2 py-0.5 text-[11px] ${COMENTARIO_COR[item.platform] || 'bg-slate-100 text-slate-700'}`}>{pick(lang, 'Comentário', 'Comment', 'Comentario')} · {platformLabel(item.platform)}</span>
                    : <span className="text-amber-500"><Estrelas n={item.rating} lang={lang} /></span>}
                  {item.kind !== 'comentario' && <span className="font-medium">{platformLabel(item.platform)}</span>}
                </div>
                <div className="font-medium text-sm text-slate-700 dark:text-slate-300 truncate mb-1">
                  {item.author_name ?? t.anonymous}
                </div>
                {item.kind === 'comentario' && item.post_context?.text && (
                  <div className="text-xs text-slate-500 truncate mb-1">{pick(lang, 'Na publicação', 'On the post', 'En la publicación')} «{item.post_context.text}»</div>
                )}
                <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 mb-2">
                  {item.review_text ?? ''}
                </p>
                <div className="text-xs text-slate-500">
                  {formatDate(item.review_date ?? item.created_at, lang)}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Right column: detail */}
        <div className={`flex-1 min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-y-auto ${selectedItem ? 'block' : 'hidden lg:block'}`}>
          {!selectedItem ? (
            <div className="h-full flex items-center justify-center text-slate-500">
              <div className="text-center">
                <InboxIcon size={48} className="mx-auto mb-4 opacity-20" />
                <p className="font-medium">{t.selectPrompt}</p>
              </div>
            </div>
          ) : (
            <div className="p-4 md:p-6 space-y-4">
              <button
                type="button"
                onClick={showAllReviews}
                className="lg:hidden flex items-center gap-1 text-sm font-medium text-brand-600"
              >
                <ArrowLeft size={16} aria-hidden /> {pick(lang, 'Todas as avaliações', 'All reviews', 'Todas las reseñas')}
              </button>
              {/* Cabeçalho do review */}
              <div>
                <div className="flex items-center justify-between text-sm text-slate-500 mb-2">
                  {selectedItem.kind === 'comentario'
                    ? <span className={`rounded-full px-2.5 py-0.5 text-xs ${COMENTARIO_COR[selectedItem.platform] || 'bg-slate-100 text-slate-700'}`}>{pick(lang, 'Comentário', 'Comment', 'Comentario')} · {platformLabel(selectedItem.platform)}</span>
                    : <span className="text-amber-500 text-base"><Estrelas n={selectedItem.rating} lang={lang} /></span>}
                  {selectedItem.kind !== 'comentario' && <span className="font-medium">{platformLabel(selectedItem.platform)}</span>}
                </div>
                <h2 id="rj-avaliacao-titulo" tabIndex={-1} className="text-xl font-bold text-slate-800 dark:text-slate-100 mb-1 outline-none">
                  {selectedItem.author_name ?? t.anonymous}
                </h2>
                <p className="text-xs text-slate-500 mb-3">
                  {formatDate(selectedItem.review_date ?? selectedItem.created_at, lang)}
                </p>
                {selectedItem.kind === 'comentario' && selectedItem.post_context && (
                  <div className="flex gap-3 rounded-lg bg-slate-50 dark:bg-slate-800 p-3 mb-3 text-sm">
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {pick(lang, 'Publicação', 'Post', 'Publicación')}{selectedItem.post_context.date ? ` · ${formatDate(selectedItem.post_context.date, lang)}` : ''}
                      </p>
                      <p className="text-slate-700 dark:text-slate-200">«{selectedItem.post_context.text || pick(lang, '(sem texto)', '(no text)', '(sin texto)')}»</p>
                      {selectedItem.post_context.permalink && (
                        <a href={selectedItem.post_context.permalink} target="_blank" rel="noopener noreferrer" className="text-brand-700 dark:text-brand-300 underline text-xs">
                          {pick(lang, `Ver no ${platformLabel(selectedItem.platform)}`, `View on ${platformLabel(selectedItem.platform)}`, `Ver en ${platformLabel(selectedItem.platform)}`)}
                        </a>
                      )}
                    </div>
                  </div>
                )}
                <p className={`text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap ${selectedItem.kind === 'comentario' ? 'border-l-[3px] border-brand-600 pl-3' : ''}`}>
                  {selectedItem.review_text ?? ''}
                </p>
                {/* RJ-16.1: avaliações de 4 ou 5 estrelas passam a post para as redes. */}
                {canTurnIntoPost(selectedItem.rating, selectedItem.review_text) && (
                  <button type="button" onClick={() => setPostFrom(selectedItem)}
                    className="mt-3 inline-flex items-center gap-2 rounded-lg bg-amber-500 px-3 py-2 text-sm font-semibold text-slate-900 hover:bg-amber-400">
                    <Sparkles size={14} /> {pick(lang, 'Transformar em post', 'Turn into a post', 'Convertir en post')}
                    <span className="rounded-full bg-white/80 px-1.5 text-[10px] font-bold uppercase">{pick(lang, 'Novo', 'New', 'Nuevo')}</span>
                  </button>
                )}
              </div>

              {/* Separador */}
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800">

                {/* Branch A — Publicada via Responder Já */}
                {selectedItem.is_published && (
                  <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-xl p-4">
                    <div className="flex items-center gap-2 mb-2">
                      <CheckCircle size={16} className="text-green-600 dark:text-green-400" />
                      <span className="text-sm font-semibold text-green-800 dark:text-green-200">
                        {/* Antes dizia sempre «Publicada no Google», também no Facebook e no Instagram. */}
                        {pick(lang, `Publicada no ${platformLabel(selectedItem.platform)}`, `Published on ${platformLabel(selectedItem.platform)}`, `Publicada en ${platformLabel(selectedItem.platform)}`)}
                      </span>
                      {selectedItem.published_at && (
                        <span className="text-xs text-green-700 dark:text-green-300 ml-auto">
                          {formatDate(selectedItem.published_at, lang)}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-green-900 dark:text-green-100 whitespace-pre-wrap leading-relaxed">
                      {selectedItem.response_text ?? ''}
                    </p>
                    {plataformaParaRetirar(selectedItem) && (
                      <button type="button" onClick={() => setConfirmUnpublish(true)} disabled={isUnpublishing}
                        className="mt-3 rounded-lg border border-red-700 bg-white px-3 py-1.5 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60 dark:border-red-400 dark:bg-transparent dark:text-red-300 dark:hover:bg-red-950/40">
                        {pick(lang, `Retirar do ${NOME_PLATAFORMA[plataformaParaRetirar(selectedItem)!]}`, `Remove from ${NOME_PLATAFORMA[plataformaParaRetirar(selectedItem)!]}`, `Retirar de ${NOME_PLATAFORMA[plataformaParaRetirar(selectedItem)!]}`)}
                      </button>
                    )}
                  </div>
                )}
                {confirmUnpublish && selectedItem.is_published && plataformaParaRetirar(selectedItem) && (() => {
                  const nome = NOME_PLATAFORMA[plataformaParaRetirar(selectedItem)!];
                  return (
                    <div role="presentation" className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => !isUnpublishing && setConfirmUnpublish(false)}>
                      <DialogPanel onClose={() => !isUnpublishing && setConfirmUnpublish(false)} labelledBy="dlg-unpublish" onClick={(e) => e.stopPropagation()}
                        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-900">
                        <h3 id="dlg-unpublish" className="text-lg font-bold text-slate-900 dark:text-white">
                          {pick(lang, `Retirar a resposta do ${nome}?`, `Remove the reply from ${nome}?`, `¿Retirar la respuesta de ${nome}?`)}
                        </h3>
                        <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">
                          {pick(lang, `A resposta deixa de aparecer no ${nome}. Fica aqui como aprovada e pode publicá-la outra vez.`, `The reply will no longer appear on ${nome}. It stays here as approved and you can post it again.`, `La respuesta deja de aparecer en ${nome}. Queda aquí como aprobada y puede publicarla otra vez.`)}
                        </p>
                        <div className="mt-5 flex justify-end gap-2">
                          <button type="button" onClick={() => setConfirmUnpublish(false)} disabled={isUnpublishing}
                            className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-800 dark:border-slate-600 dark:text-slate-200">
                            {pick(lang, 'Cancelar', 'Cancel', 'Cancelar')}
                          </button>
                          <button type="button" onClick={executeUnpublish} disabled={isUnpublishing} aria-busy={isUnpublishing}
                            className="rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-60">
                            {isUnpublishing ? pick(lang, 'A retirar…', 'Removing…', 'Retirando…') : pick(lang, 'Retirar', 'Remove', 'Retirar')}
                          </button>
                        </div>
                      </DialogPanel>
                    </div>
                  );
                })()}

                {/* Branch B — Respondida externamente (fora do Responder Já) */}
                {!selectedItem.is_published && selectedItem.external_response_text && (
                  <div className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-4">
                    <div className="flex items-center gap-2 mb-2">
                      <ExternalLink size={16} className="text-slate-500 dark:text-slate-400" />
                      <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                        {t.statusExternal}
                      </span>
                      {selectedItem.external_response_at && (
                        <span className="text-xs text-slate-500 dark:text-slate-400 ml-auto">
                          {formatDate(selectedItem.external_response_at, lang)}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                      {selectedItem.external_response_text}
                    </p>
                  </div>
                )}

                {/* Branch C — Resposta gerada, ainda não publicada */}
                {!selectedItem.is_published && !selectedItem.external_response_text && selectedItem.response_id !== null && (
                  <div id="rj-resposta" role="group" tabIndex={-1} aria-label={pick(lang, 'Resposta', 'Reply', 'Respuesta')} className="space-y-3 outline-none">
                    <ResponseCard
                      review={inboxItemToReviewData(selectedItem, t.anonymous)}
                      lang={lang}
                      onAccept={async (text) => {
                        if (selectedItem.response_id == null) return;
                        await accept(selectedItem.response_id, text);
                        recuperarFoco('rj-resposta');
                      }}
                      onDiscard={async () => {
                        if (selectedItem.response_id == null) return;
                        await discard(selectedItem.response_id);
                        recuperarFoco('rj-resposta');
                      }}
                      onRegenerate={async () => {
                        if (selectedItem.response_id == null) return;
                        await regenerate(selectedItem.response_id);
                        recuperarFoco('rj-resposta');
                      }}
                      isWorking={isActionWorking}
                    />

                    {/* Botão Publicar — só visível quando aprovada e não publicada */}
                    {(selectedItem.approval_status === 'approved' ||
                      selectedItem.approval_status === 'edited') && (
                      publishModeFor(selectedItem.platform, selectedItem.external_id) === 'assisted' ? (
                        <div className="space-y-2">
                          <p className="text-xs text-slate-500 dark:text-slate-400">{t.assistedHint}</p>
                          <div className="flex flex-col sm:flex-row gap-2">
                            <button
                              onClick={handleAssistedCopy}
                              className="flex-1 flex items-center justify-center gap-2 bg-brand-600 hover:bg-brand-700 text-white px-4 py-2.5 rounded-lg text-sm font-semibold transition-colors"
                            >
                              <ExternalLink size={16} />
                              {t.copyAndOpen} {platformLabel(selectedItem.platform)}
                            </button>
                            <button
                              onClick={handleMarkPublished}
                              disabled={isPublishing}
                              className="flex-1 flex items-center justify-center gap-2 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 text-slate-700 dark:text-slate-200 px-4 py-2.5 rounded-lg text-sm font-semibold transition-colors"
                            >
                              <CheckCircle size={16} />
                              {t.markPublished}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          id="rj-publish-btn"
                          onClick={handlePublish}
                          disabled={waiting.has(selectedItem.id)}
                          className="w-full flex items-center justify-center gap-2 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 disabled:cursor-not-allowed text-white px-4 py-2.5 rounded-lg text-sm font-semibold transition-colors"
                        >
                          <Send size={16} />
                          {publishModeFor(selectedItem.platform, selectedItem.external_id) === 'facebook' ? t.publishToFacebook : publishModeFor(selectedItem.platform, selectedItem.external_id) === 'instagram' ? pick(lang, 'Responder no Instagram', 'Reply on Instagram', 'Responder en Instagram') : t.publishToGoogle}
                        </button>
                      )
                    )}
                  </div>
                )}

                {/* Branch D — Sem resposta. CTA para gerar com IA. */}
                {!selectedItem.is_published && !selectedItem.external_response_text && selectedItem.response_id === null && (
                  <div className="flex flex-col items-center justify-center py-8 px-4 text-center">
                    <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">
                      {selectedItem.kind === 'comentario' ? pick(lang, 'Este comentário ainda não tem resposta.', 'This comment has no reply yet.', 'Este comentario aún no tiene respuesta.') : t.noResponseYet}
                    </p>
                    <button
                      onClick={handleGenerateForReview}
                      disabled={isGenerating}
                      aria-busy={isGenerating}
                      className="flex items-center justify-center gap-2 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 disabled:cursor-not-allowed text-white px-5 py-2.5 rounded-lg text-sm font-semibold transition-colors"
                    >
                      <Sparkles size={16} />
                      {isGenerating ? t.generatingResponse : t.respondWithAI}
                    </button>
                  </div>
                )}

              </div>
            </div>
          )}
        </div>

      </div>

      {/* === Drawer: Nova resposta manual === */}
      {isManualOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-end">
          {/* Backdrop */}
          <button
            type="button"
            aria-label={t.manualClose}
            className="fixed inset-0 bg-black/50 transition-opacity"
            onClick={fecharGavetaManual}
          />

          {/* Drawer panel: DialogPanel prende o foco, devolve-o ao fechar e fecha com Escape (RJ-A11Y.1). */}
          <DialogPanel
            onClose={fecharGavetaManual}
            labelledBy="manual-drawer-title"
            className={[
              'relative z-10 w-full mx-auto bg-white dark:bg-slate-900 shadow-2xl',
              'max-w-2xl rounded-t-2xl',
              'max-h-[90vh] overflow-y-auto',
              'transform transition-transform duration-300 ease-out',
              'translate-y-0',
            ].join(' ')}
          >
            {/* Header */}
            <div className="sticky top-0 z-10 flex items-center justify-between bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-700 px-6 py-4">
              <h2 id="manual-drawer-title" className="text-lg font-semibold text-slate-900 dark:text-white">
                {t.newManual}
              </h2>
              <button
                type="button"
                onClick={fecharGavetaManual}
                aria-label={t.manualClose}
                className="rounded-md p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleManualSubmit} className="px-6 py-5 space-y-5">
              {/* Plataforma */}
              <div>
                <label htmlFor="manual-campo-1" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">
                  {t.manualPlatform} <span className="text-red-500">*</span>
                </label>
                <select id="manual-campo-1"
                  value={manualPlatform}
                  onChange={(e) => setManualPlatform(e.target.value)}
                  className="w-full rounded-md border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500 dark:bg-slate-950 dark:text-white"
                  required
                >
                  <option value="">{t.manualPlatformPick}</option>
                  <option value="google">Google</option>
                  <option value="booking">Booking.com</option>
                  <option value="tripadvisor">TripAdvisor</option>
                  <option value="facebook">Facebook</option>
                  <option value="instagram">Instagram</option>
                </select>
              </div>

              {/* Nome cliente */}
              <div>
                <label htmlFor="manual-campo-2" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">
                  {t.manualAuthorName} <span className="text-slate-500 font-normal">{t.manualOptional}</span>
                </label>
                <input id="manual-campo-2"
                  type="text"
                  value={manualAuthorName}
                  onChange={(e) => setManualAuthorName(e.target.value)}
                  placeholder={t.anonymous}
                  className="w-full rounded-md border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500 dark:bg-slate-950 dark:text-white"
                  maxLength={200}
                />
              </div>

              {/* Rating */}
              <div>
                <span id="manual-campo-3" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">
                  {t.manualRating} <span className="text-red-500">*</span>
                </span>
                <div role="group" aria-labelledby="manual-campo-3" className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setManualRating(n)}
                      aria-pressed={manualRating === n}
                      aria-label={n === 1 ? t.manualRatingStar : t.manualRatingStars.replace('{n}', String(n))}
                      className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-500"
                    >
                      <Star
                        className={[
                          'h-6 w-6',
                          manualRating >= n
                            ? 'text-yellow-400 fill-yellow-400'
                            : 'text-slate-300',
                        ].join(' ')}
                      />
                    </button>
                  ))}
                </div>
              </div>

              {/* Texto review */}
              <div>
                <label htmlFor="manual-campo-4" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">
                  {t.manualReviewText} <span className="text-red-500">*</span>
                </label>
                <textarea id="manual-campo-4"
                  value={manualReviewText}
                  onChange={(e) => setManualReviewText(e.target.value)}
                  rows={4}
                  maxLength={5000}
                  className="w-full rounded-md border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500 dark:bg-slate-950 dark:text-white"
                  required
                />
                <p className="text-xs text-slate-500 mt-1">{manualReviewText.length} / 5000</p>
              </div>

              {/* Data review */}
              <div>
                <label htmlFor="manual-campo-5" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">
                  {t.manualReviewDate}
                </label>
                <input id="manual-campo-5"
                  type="date"
                  value={manualReviewDate}
                  onChange={(e) => setManualReviewDate(e.target.value)}
                  className="w-full rounded-md border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500 dark:bg-slate-950 dark:text-white"
                />
              </div>

              {/* Separator + bloco resposta externa */}
              <div className="pt-4 border-t border-slate-200 dark:border-slate-700">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">
                  {t.manualExternalTitle}
                </p>
                <p className="text-xs text-slate-500 mb-3">
                  {t.manualExternalHelp}
                </p>

                {/* Texto resposta externa */}
                <div className="mb-4">
                  <label htmlFor="manual-campo-6" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">
                    {t.manualExternalText}
                  </label>
                  <textarea id="manual-campo-6"
                    value={manualExternalText}
                    onChange={(e) => setManualExternalText(e.target.value)}
                    rows={3}
                    maxLength={5000}
                    className="w-full rounded-md border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500 dark:bg-slate-950 dark:text-white"
                  />
                  {manualExternalText.length > 0 && (
                    <p className="text-xs text-slate-500 mt-1">{manualExternalText.length} / 5000</p>
                  )}
                </div>

                {/* Data resposta externa */}
                <div>
                  <label htmlFor="manual-campo-7" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">
                    {t.manualExternalDate}
                  </label>
                  <input id="manual-campo-7"
                    type="date"
                    value={manualExternalDate}
                    onChange={(e) => setManualExternalDate(e.target.value)}
                    disabled={!manualExternalText.trim()}
                    className="w-full rounded-md border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500 disabled:bg-slate-50 dark:disabled:bg-slate-800 disabled:text-slate-400 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              {/* Erro inline */}
              {manualError && (
                <div role="alert" className="rounded-md bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">
                  {manualError}
                </div>
              )}

              {/* Actions */}
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={closeManualDrawer}
                  disabled={isSubmittingManual}
                  className="rounded-md border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                >
                  {t.manualCancel}
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingManual}
                  className="inline-flex items-center gap-2 rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
                >
                  {isSubmittingManual ? t.manualSubmitting : t.manualSubmit}
                </button>
              </div>
            </form>
          </DialogPanel>
        </div>
      )}
      {postFrom && <ReviewToPostModal review={postFrom} onClose={() => setPostFrom(null)} />}
    </div>
  );
};

export default Inbox;
