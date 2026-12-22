import React from 'react';
import { Platform } from '../types';
import { useT } from '../utils/i18n';
import { ExternalLink, CircleCheckBig, RefreshCw, MessageSquareText } from 'lucide-react';
import { translations, Language } from '../utils/translations';
import { useAuth, useUser } from '@clerk/clerk-react';
import { notifyError, notifySuccess } from '../utils/notify';
import { buildAuthHeaders } from '../utils/api';
import { createLatestGuard } from '../shared/latest-request';

type PlatformConnection = {
  connected: boolean;
  status: string;
  lastSyncAt?: string;
  // RJ-4.7 (Facebook): disponível para esta conta.
  available?: boolean;
  /** Página do Facebook ou local do Google ligado a este negócio, ou os que há para escolher. */
  pageName?: string | null;
  pages?: { id: string; name: string; usedBy?: string }[];
};

/** Última opção da lista de páginas ou locais: autorizar outra conta (a pessoa entrou com a conta errada). */
const OTHER_ACCOUNT = 'outra-conta';

interface PlatformListProps {
  lang: Language;
  establishmentId?: number | null;
  planId?: string;
  /** Abre a avaliação na Caixa de entrada, onde se pode aceitar, refazer, editar ou descartar. */
  onOpenReview?: (reviewId: number, establishmentId: number | null) => void;
}

const PlatformList: React.FC<PlatformListProps> = ({ lang, establishmentId, planId = "free", onOpenReview }) => {
  const t = translations[lang].app;
  const tr = useT();
  const { getToken } = useAuth();
  const { user } = useUser();
  const [connections, setConnections] = React.useState<Record<string, PlatformConnection>>({});
  const [loadingPlatform, setLoadingPlatform] = React.useState<string | null>(null);
  const [pendingItems, setPendingItems] = React.useState<any[]>([]);
  const [syncingGoogle, setSyncingGoogle] = React.useState(false);
  const clerkUserId = user?.id;

  const hasAnyConnection = React.useMemo(
    () => (Object.values(connections) as PlatformConnection[]).some((c) => c?.connected),
    [connections]
  );

  const statusRequests = React.useRef(createLatestGuard());
  const loadStatus = React.useCallback(async () => {
    if (!clerkUserId) return;
    const requestId = statusRequests.current.start();
    const headers = await buildAuthHeaders({ getToken });
    const response = await fetch(`/api/platforms/status?establishmentId=${establishmentId ?? ''}`, { headers });
    const data = response.ok ? await response.json() : {}; // sem resposta, não ficam no ecrã as ligações de outro negócio
    // Trocou-se de negócio entretanto: esta resposta já não é a do que está escolhido.
    if (statusRequests.current.isLatest(requestId)) setConnections(data);
  }, [clerkUserId, establishmentId, getToken]);
  // Ligar demora: no fim, pergunta pelo negócio que estiver escolhido nessa altura (no arranque ainda não há nenhum).
  const loadStatusNow = React.useRef(loadStatus);
  loadStatusNow.current = loadStatus;

  React.useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  // Regresso da autorização do Google e do Facebook (RJ-4.7): diz o que aconteceu. Com o Google ligado, importa
  // logo as avaliações (22/12/2026: antes não dizia nada e a Caixa de entrada ficava vazia até à noite).
  React.useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const platform = query.get('platformConnect');
    if (platform !== 'facebook' && platform !== 'google') return;
    const status = query.get('status');
    const ticket = query.get('ticket');
    // A autorização voltou: a ligação só fica feita com a sessão da conta que a começou (POST /finish).
    if (status === 'finish' && ticket) finishConnection(platform, ticket);
    else announceConnection(platform, status, establishmentId);
    for (const key of ['platformConnect', 'status', 'establishmentId', 'ticket']) query.delete(key);
    const rest = query.toString();
    window.history.replaceState({}, '', `${window.location.pathname}${rest ? `?${rest}` : ''}`);
  }, []);

  const finishConnection = async (platform: string, ticket: string) => {
    setLoadingPlatform(platform);
    try {
      const headers = await buildAuthHeaders({ getToken });
      const response = await fetch('/api/platforms/finish', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ticket }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) { notifyError(data?.error || tr('Não foi possível ligar esta plataforma.', 'Could not connect this platform.', 'No se pudo conectar esta plataforma.')); return; }
      announceConnection(platform, data.status, data.establishmentId);
      await loadStatusNow.current();
    } catch {
      announceConnection(platform, 'error', null);
    } finally {
      setLoadingPlatform(null);
    }
  };

  const announceConnection = (platform: string, status: string | null, id: number | null | undefined) => {
    if (platform === 'google') {
      if (status === 'connected') { notifySuccess(tr('Google ligado. A importar as avaliações…', 'Google connected. Importing the reviews…', 'Google conectado. Importando las reseñas…')); syncGoogle(id); }
      else if (status === 'choose_location') notifySuccess(tr('Esta conta do Google tem vários locais. Escolha o deste negócio.', 'This Google account has several locations. Choose the one for this business.', 'Esta cuenta de Google tiene varias ubicaciones. Elija la de este negocio.'));
      else if (status === 'no_locations') notifyError(tr('Esta conta do Google não gere nenhum Perfil da Empresa.', 'This Google account does not manage any Business Profile.', 'Esta cuenta de Google no gestiona ningún Perfil de Empresa.'));
      else if (status === 'location_in_use') notifyError(tr('Os locais desta conta do Google já estão ligados a outros negócios seus.', 'The locations in this Google account are already connected to other businesses of yours.', 'Las ubicaciones de esta cuenta de Google ya están conectadas a otros negocios suyos.'));
      else if (status) notifyError(tr('Não foi possível ligar o Google. Tente novamente.', 'Could not connect Google. Please try again.', 'No se pudo conectar Google. Inténtelo de nuevo.'));
    }
    else if (status === 'connected') notifySuccess(tr('Página de Facebook ligada.', 'Facebook page connected.', 'Página de Facebook conectada.'));
    else if (status === 'choose_page') notifySuccess(tr('Escolha qual das suas páginas de Facebook quer ligar.', 'Choose which of your Facebook pages to connect.', 'Elija cuál de sus páginas de Facebook quiere conectar.'));
    else if (status === 'no_pages') notifyError(tr('Esta conta do Facebook não gere nenhuma página.', 'This Facebook account does not manage any page.', 'Esta cuenta de Facebook no gestiona ninguna página.'));
    else if (status) notifyError(tr('Não foi possível ligar o Facebook. Tente novamente.', 'Could not connect Facebook. Please try again.', 'No se pudo conectar Facebook. Inténtelo de nuevo.'));
  };

  /** Página do Facebook ou local do Google, quando a conta gere vários. */
  const handleChoose = async (platform: string, id: string) => {
    const google = platform === 'google';
    setLoadingPlatform(platform);
    try {
      const headers = await buildAuthHeaders({ getToken });
      const response = await fetch(google ? '/api/platforms/google/select-location' : '/api/platforms/facebook/select-page', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ [google ? 'locationId' : 'pageId']: id, establishmentId }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) notifyError(data?.error || tr('Não foi possível ligar esta plataforma.', 'Could not connect this platform.', 'No se pudo conectar esta plataforma.'));
      else if (google) announceConnection('google', 'connected', establishmentId);
      else notifySuccess(tr(`Página ${data.pageName} ligada.`, `Page ${data.pageName} connected.`, `Página ${data.pageName} conectada.`));
      await loadStatusNow.current();
    } finally {
      setLoadingPlatform(null);
    }
  };

  const pendingRequests = React.useRef(createLatestGuard());
  const loadPending = React.useCallback(async () => {
    const requestId = pendingRequests.current.start();
    if (!clerkUserId) {
      setPendingItems([]);
      return;
    }
    const headers = await buildAuthHeaders({ getToken });
    // Agência: só as avaliações do cliente escolhido (antes vinham as de todos os clientes).
    const query = establishmentId ? `?establishmentId=${establishmentId}` : '';
    const response = await fetch(`/api/reviews-ai/pending${query}`, { headers });
    // Trocou-se de cliente entretanto: a resposta deste pedido já não é a que está à vista.
    if (!pendingRequests.current.isLatest(requestId)) return;
    if (!response.ok) {
      setPendingItems([]);
      return;
    }
    const data = await response.json();
    if (!pendingRequests.current.isLatest(requestId)) return;
    setPendingItems(Array.isArray(data?.items) ? data.items : []);
  }, [clerkUserId, establishmentId, getToken]);

  React.useEffect(() => {
    loadPending();
  }, [loadPending, connections]);
  // A importação demora: quando acaba, atualiza a lista do negócio que estiver escolhido nessa altura.
  const loadPendingNow = React.useRef(loadPending);
  loadPendingNow.current = loadPending;

  const handleConnect = async (platformKey: string) => {
    if (!clerkUserId) return;
    setLoadingPlatform(platformKey);
    try {
      const clerkToken = await getToken();
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (clerkToken) headers['Authorization'] = `Bearer ${clerkToken}`;

      const response = await fetch(`/api/platforms/connect/${platformKey}`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ establishmentId }),
      });
      if (response.status === 402) {
        const payload = await response.json().catch(() => ({}));
        const allowed = payload?.allowed === "unlimited" ? "ilimitado" : payload?.allowed ?? 1;
        notifyError(tr(`Atingiu o limite de plataformas do seu plano (${allowed}). Mude de plano para continuar.`, `You have reached your plan's platform limit (${allowed}). Upgrade to continue.`, `Ha alcanzado el límite de plataformas de su plan (${allowed}). Cambie de plan para continuar.`));
        return;
      }
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        notifyError(data?.error || tr('Não foi possível ligar esta plataforma.', 'Could not connect this platform.', 'No se pudo conectar esta plataforma.'));
        return;
      }
      if (data?.oauthUrl) {
        window.location.href = data.oauthUrl;
        return;
      }
      await loadStatusNow.current();
    } finally {
      setLoadingPlatform(null);
    }
  };

  const handleDisconnect = async (platformKey: string) => {
    if (!clerkUserId) return;
    setLoadingPlatform(platformKey);
    try {
      const clerkToken = await getToken();
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (clerkToken) headers['Authorization'] = `Bearer ${clerkToken}`;

      await fetch(`/api/platforms/disconnect/${platformKey}`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ establishmentId }),
      });
      await loadStatusNow.current();
    } finally {
      setLoadingPlatform(null);
    }
  };

  const googleMissing = connections.google?.status === 'pending_location'
    ? tr('Escolha o local do Google deste negócio para sincronizar as avaliações.', "Choose this business's Google location to sync the reviews.", 'Elija la ubicación de Google de este negocio para sincronizar las reseñas.')
    : tr('Ligue o Perfil da Empresa no Google para sincronizar avaliações reais.', 'Connect your Google Business Profile to sync real reviews.', 'Conecte su Perfil de Empresa en Google para sincronizar reseñas reales.');
  const handleSyncGoogle = async () => {
    if (!clerkUserId) return;
    if (!connections.google?.connected) {
      notifyError(googleMissing);
      return;
    }
    await syncGoogle(establishmentId);
  };

  const syncGoogle = async (id: number | null | undefined) => {
    setSyncingGoogle(true);
    try {
      const headers = await buildAuthHeaders({ getToken });
      const response = await fetch(`/api/platforms/sync/google?establishmentId=${id ?? ''}`, { headers });
      if (!response.ok) {
        const errorPayload = await response.json().catch(() => ({}));
        notifyError(errorPayload?.error || tr('Falha ao sincronizar o Google.', 'Google sync failed.', 'Error al sincronizar Google.'));
        await loadStatusNow.current(); // a ligação pode ter caducado ou ficado à espera de local
        return;
      }
      await loadPendingNow.current();
      notifySuccess(tr('Sincronização do Google concluída.', 'Google sync complete.', 'Sincronización de Google completada.'));
    } catch {
      notifyError(tr('Falha ao sincronizar o Google.', 'Google sync failed.', 'Error al sincronizar Google.'));
    } finally {
      setSyncingGoogle(false);
    }
  };

  /** Autorizado, mas falta escolher a página ou o local. */
  const choosing = (key: string) => ['pending_page', 'pending_location'].includes(connections[key]?.status);
  const chooseLabel = (key: string) => (key === 'google' ? tr('Escolha o local', 'Choose the location', 'Elija la ubicación') : tr('Escolha a página', 'Choose the page', 'Elija la página'));

  // Ideally descriptions should be in translations too, but for brevity keeping some static here
  const platformInfo = [
    {
      name: Platform.GOOGLE,
      key: 'google',
      description: tr('Avaliações do Google Maps e da Pesquisa, sincronizadas de hora a hora, das 8h às 22h.', 'Reviews from Google Maps and Search, synced every hour from 8 am to 10 pm.', 'Reseñas de Google Maps y de la Búsqueda, sincronizadas cada hora, de 8 a 22 h.'),
      url: "https://www.google.com/business/",
      color: "bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-900"
    },
    {
      name: Platform.THE_FORK,
      key: 'thefork',
      comingSoon: true,
      description: tr('Reservas e avaliações de restaurantes.', 'Restaurant bookings and reviews.', 'Reservas y reseñas de restaurantes.'),
      url: "https://www.theforkmanager.com/",
      color: "bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900"
    },
    {
      name: Platform.BOOKING,
      key: 'booking',
      comingSoon: true,
      assisted: true,
      description: tr('Avaliações de hóspedes de alojamento.', 'Reviews from accommodation guests.', 'Reseñas de huéspedes de alojamiento.'),
      url: "https://admin.booking.com/",
      color: "bg-indigo-50 dark:bg-indigo-900/20 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-900"
    },
    {
      name: Platform.TRIPADVISOR,
      key: 'tripadvisor',
      comingSoon: true,
      assisted: true,
      description: tr('Avaliações de restaurantes, alojamento e atividades.', 'Reviews of restaurants, accommodation and activities.', 'Reseñas de restaurantes, alojamiento y actividades.'),
      url: "https://www.tripadvisor.com/Owners",
      color: "bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-300 border-green-200 dark:border-green-900"
    },
    {
      name: Platform.AIRBNB,
      key: 'airbnb',
      comingSoon: true,
      description: tr('Avaliações de alojamento local.', 'Short-term rental reviews.', 'Reseñas de alojamiento turístico.'),
      url: "https://www.airbnb.com/hosting",
      color: "bg-rose-50 dark:bg-rose-900/20 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-900"
    },
    {
      name: Platform.FACEBOOK,
      key: 'facebook',
      // RJ-4.7: ligação pronta; abre conta a conta até a Meta aprovar a app.
      comingSoon: !connections.facebook?.available,
      description: tr('Recomendações da sua página de Facebook.', 'Recommendations on your Facebook page.', 'Recomendaciones de su página de Facebook.'),
      url: "https://business.facebook.com/",
      color: "bg-sky-50 dark:bg-sky-900/20 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-900"
    },
    {
      name: Platform.YELP,
      key: 'yelp',
      comingSoon: true,
      description: tr('Avaliações de negócios locais.', 'Local business reviews.', 'Reseñas de negocios locales.'),
      url: "https://biz.yelp.com/",
      color: "bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 border-red-200 dark:border-red-900"
    },
    {
      name: Platform.UBER_EATS,
      key: 'uber_eats',
      comingSoon: true,
      description: tr('Avaliações de entregas ao domicílio.', 'Food delivery reviews.', 'Reseñas de comida a domicilio.'),
      url: "https://merchants.ubereats.com/",
      color: "bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-300 border-green-200 dark:border-green-900"
    },
    {
      name: Platform.EXPEDIA,
      key: 'expedia',
      comingSoon: true,
      description: tr('Avaliações de reservas de viagem e alojamento.', 'Travel and accommodation booking reviews.', 'Reseñas de reservas de viajes y alojamiento.'),
      url: "https://apps.expediapartnercentral.com/",
      color: "bg-yellow-50 dark:bg-yellow-900/20 text-yellow-700 dark:text-yellow-300 border-yellow-200 dark:border-yellow-900"
    }
  ];

  return (
    <div className="space-y-6">
      <div className="bg-brand-900 dark:bg-slate-800 rounded-xl p-8 text-white text-center shadow-lg">
        <h2 className="text-3xl font-bold mb-4">{t.platformsTitle}</h2>
        <p className="text-brand-100 dark:text-slate-300 max-w-2xl mx-auto text-lg">
          {t.platformsDesc}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {platformInfo.map((p) => (
          <div key={p.name} className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-md transition-all p-6 flex flex-col h-full animate-fade-in">
            {/* RJ-4.5: só o Google tem ligação real; as outras mostram «Sem ligação direta» (avaliações adicionadas à mão). */}
            <div className={`w-fit px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wide border mb-4 ${p.comingSoon ? 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700' : p.color}`}>
              {(p as any).assisted ? tr('Modo assistido', 'Assisted mode', 'Modo asistido') : p.comingSoon ? tr('Sem ligação direta', 'No direct connection', 'Sin conexión directa') : t.supported}
            </div>
            <h3 className="text-xl font-bold text-slate-800 dark:text-white mb-2">{p.name}</h3>
            <p className="text-slate-600 dark:text-slate-400 mb-6 flex-grow text-sm leading-relaxed">
              {p.description}
            </p>
            <div className="mt-auto space-y-3">
              <a
                href={p.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 text-brand-600 dark:text-brand-400 font-medium hover:text-brand-800 dark:hover:text-brand-300 transition-colors"
              >
                {t.manageOn} {p.name.split(' ')[0]} <ExternalLink size={16} />
              </a>

              {p.key && (
                <div className="flex items-center justify-between gap-3">
                  <span className={`text-xs font-semibold ${connections[p.key]?.connected ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'}`}>
                    {(p as any).assisted ? tr('Adicione a avaliação na Caixa de entrada; a resposta é copiada e esta plataforma abre para a colar.', 'Add the review in the Inbox; the reply is copied and this platform opens so you can paste it.', 'Añada la reseña en la Bandeja de entrada; la respuesta se copia y esta plataforma se abre para pegarla.')
                      : p.comingSoon ? tr('Adicione as avaliações à mão na Caixa de entrada', 'Add reviews manually in the Inbox', 'Añada las reseñas a mano en la Bandeja de entrada')
                      : connections[p.key]?.connected ? (connections[p.key]?.pageName ? `${tr('Ligado', 'Connected', 'Conectado')}: ${connections[p.key]?.pageName}` : tr('Ligado', 'Connected', 'Conectado'))
                      : choosing(p.key) ? chooseLabel(p.key) : tr('Não ligado', 'Not connected', 'No conectado')}
                  </span>
                  {!p.comingSoon && choosing(p.key) ? (
                    <select
                      value=""
                      aria-label={chooseLabel(p.key)}
                      disabled={loadingPlatform === p.key}
                      onChange={(e) => (e.target.value === OTHER_ACCOUNT ? handleConnect(p.key) : handleChoose(p.key, e.target.value))}
                      className="max-w-[10rem] rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
                    >
                      <option value="" disabled>{p.key === 'google' ? tr('Local…', 'Location…', 'Ubicación…') : tr('Página…', 'Page…', 'Página…')}</option>
                      {connections[p.key]?.pages?.map((page) => (
                        <option key={page.id} value={page.id} disabled={!!page.usedBy}>
                          {page.usedBy ? `${page.name} (${tr('já ligado a', 'already connected to', 'ya conectado a')} ${page.usedBy})` : page.name}
                        </option>
                      ))}
                      <option value={OTHER_ACCOUNT}>{tr('Usar outra conta…', 'Use another account…', 'Usar otra cuenta…')}</option>
                    </select>
                  ) : p.comingSoon && !(p as any).assisted ? (
                    <span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {tr('Adicionar à mão', 'Add by hand', 'Añadir a mano')}
                    </span>
                  ) : (p as any).assisted ? null : connections[p.key]?.connected ? (
                    <button
                      onClick={() => handleDisconnect(p.key)}
                      disabled={loadingPlatform === p.key}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700"
                    >
                      {loadingPlatform === p.key ? tr('A desligar…', 'Disconnecting…', 'Desconectando…') : tr('Desligar', 'Disconnect', 'Desconectar')}
                    </button>
                  ) : (
                    <button
                      onClick={() => handleConnect(p.key)}
                      disabled={loadingPlatform === p.key || !clerkUserId}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white disabled:opacity-60"
                    >
                      {loadingPlatform === p.key ? tr('A ligar…', 'Connecting…', 'Conectando…') : tr('Ligar', 'Connect', 'Conectar')}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h3 className="text-lg font-bold text-slate-800 dark:text-white">{tr('Avaliações pendentes', 'Pending reviews', 'Reseñas pendientes')}</h3>
          <button
            onClick={handleSyncGoogle}
            disabled={syncingGoogle}
            title={connections.google?.connected ? tr('Sincronizar avaliações do Google', 'Sync Google reviews', 'Sincronizar reseñas de Google') : googleMissing}
            className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-3 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw size={14} className={syncingGoogle ? 'animate-spin' : ''} />
            {syncingGoogle ? tr('A sincronizar…', 'Syncing…', 'Sincronizando…') : tr('Sincronizar Google', 'Sync Google', 'Sincronizar Google')}
          </button>
        </div>
        {!connections.google?.connected && (
          <p className="mb-3 text-xs text-amber-700 dark:text-amber-400">
            {googleMissing}
          </p>
        )}
        {pendingItems.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {hasAnyConnection
              ? tr('Sem avaliações por responder.', 'No reviews waiting for a reply.', 'No hay reseñas pendientes de respuesta.')
              : tr('Ligue uma plataforma para começar a receber avaliações.', 'Connect a platform to start receiving reviews.', 'Conecte una plataforma para empezar a recibir reseñas.')}
          </p>
        ) : (
          <div className="space-y-3">
            {pendingItems.map((item) => (
              <div key={item.responseId || item.reviewId} className="rounded-lg border border-slate-200 p-4 dark:border-slate-700">
                <div className="mb-2 flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold uppercase tracking-wide text-brand-600">{item.platform || 'google'}</span>
                  <span className="text-xs text-slate-500">{item.customerName || tr('Cliente', 'Customer', 'Cliente')}</span>
                </div>
                <p className="mb-3 text-sm text-slate-700 dark:text-slate-300">{item.reviewText || item.responseText || ''}</p>
                {/* 08/12/2026: antes gerava aqui outra resposta solta (sem ligação à avaliação, sem «Refazer»).
                    A resposta já existe: abre-se na Caixa de entrada para a aceitar, refazer, editar ou descartar. */}
                {onOpenReview && item.reviewId ? (
                  <button
                    type="button"
                    onClick={() => onOpenReview(Number(item.reviewId), item.establishmentId != null ? Number(item.establishmentId) : null)}
                    className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                  >
                    <MessageSquareText size={14} />
                    {tr('Rever na Caixa de entrada', 'Review in the Inbox', 'Revisar en la Bandeja de entrada')}
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>
      
      <div className="bg-slate-50 dark:bg-slate-900 rounded-xl p-6 border border-slate-200 dark:border-slate-800 mt-8 flex items-start gap-4">
         <CircleCheckBig className="text-brand-600 dark:text-brand-400 flex-shrink-0" size={24} />
         <div>
            <h4 className="font-bold text-slate-800 dark:text-white text-lg">{t.whyCentralize}</h4>
            <p className="text-slate-600 dark:text-slate-400 mt-1">
                {t.whyCentralizeDesc}
            </p>
         </div>
      </div>
    </div>
  );
};

export default PlatformList;