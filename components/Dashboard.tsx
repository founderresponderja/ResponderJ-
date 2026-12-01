
import React from 'react';
import { useT } from '../utils/i18n';
import { buildAuthHeaders } from '../utils/api';
import { Activity, CreditCard, MessageSquare, Star } from 'lucide-react';

interface DashboardProps {
  currentPlan: string;
  responsesRemaining: number;
}

const Dashboard: React.FC<DashboardProps> = ({ currentPlan, responsesRemaining }) => {
  const t = useT();
  const [analytics, setAnalytics] = React.useState<{
    totalReviewsReceived: number;
    totalResponsesGenerated: number;
    responseRate: number;
    averageRatingByPlatform: Record<string, number>;
    pendingApprovals: number;
    creditsRemaining: number;
  } | null>(null);

  // A carregar, erro ou pronto: um erro a carregar não pode parecer «sem dados».
  const [state, setState] = React.useState<'loading' | 'error' | 'ready'>('loading');

  const loadAnalytics = React.useCallback(async () => {
    setState('loading');
    try {
      const response = await fetch('/api/analytics/dashboard', { headers: await buildAuthHeaders() });
      if (!response.ok) throw new Error(String(response.status));
      setAnalytics(await response.json());
      setState('ready');
    } catch {
      setState('error');
    }
  }, []);

  React.useEffect(() => { void loadAnalytics(); }, [loadAnalytics]);

  if (state === 'loading') {
    return <p className="p-12 text-center text-slate-500" role="status">{t('A carregar as estatísticas…', 'Loading statistics…', 'Cargando las estadísticas…')}</p>;
  }

  if (state === 'error') {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 min-h-[300px]" role="alert">
        <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-2">{t('Não foi possível carregar as estatísticas', 'Could not load the statistics', 'No se pudieron cargar las estadísticas')}</h2>
        <p className="text-slate-600 dark:text-slate-300 max-w-md mb-6">{t('Os seus dados estão guardados. Tente outra vez daqui a pouco.', 'Your data is safe. Please try again in a moment.', 'Sus datos están guardados. Inténtelo de nuevo en un momento.')}</p>
        <button type="button" onClick={() => void loadAnalytics()} className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">{t('Tentar outra vez', 'Try again', 'Intentar de nuevo')}</button>
      </div>
    );
  }

  if (!analytics?.totalResponsesGenerated && !analytics?.totalReviewsReceived) {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-center bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 animate-fade-in min-h-[400px]">
        <div className="w-24 h-24 bg-slate-100 dark:bg-slate-800 rounded-full flex items-center justify-center mb-6">
           <MessageSquare className="w-10 h-10 text-slate-500 dark:text-slate-500" />
        </div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-2">{t('Sem dados para mostrar', 'No data to show', 'Sin datos para mostrar')}</h2>
        <p className="text-slate-500 dark:text-slate-400 max-w-md mb-8">
           {t('O painel enche-se com as avaliações da Caixa de entrada e as respostas que gerar.', 'The dashboard fills up with the reviews in your Inbox and the replies you generate.', 'El panel se llena con las reseñas de la Bandeja de entrada y las respuestas que genere.')}
        </p>
      </div>
    );
  }

  const totalReviewsReceived = analytics?.totalReviewsReceived ?? 0;
  const totalResponsesGenerated = analytics?.totalResponsesGenerated ?? 0;
  const responseRate = analytics?.responseRate ?? 0;
  const pendingApprovals = analytics?.pendingApprovals ?? 0;
  const creditsRemaining = analytics?.creditsRemaining ?? responsesRemaining;
  const averageRatingByPlatform = analytics?.averageRatingByPlatform || {};


  return (
    <div className="space-y-8 animate-fade-in">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-800 dark:text-white">{t('Painel', 'Dashboard', 'Panel')}</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t('Números das suas avaliações e respostas.', 'Figures for your reviews and replies.', 'Cifras de sus reseñas y respuestas.')}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-lg hover:shadow-xl transition-all">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500 dark:text-slate-400 mb-1">{t('Total de avaliações recebidas', 'Total reviews received', 'Total de reseñas recibidas')}</p>
              <p className="text-3xl font-bold text-slate-900 dark:text-white">{totalReviewsReceived}</p>
            </div>
            <div className="w-12 h-12 bg-indigo-100 dark:bg-indigo-900/30 rounded-xl flex items-center justify-center">
              <MessageSquare className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
            </div>
          </div>
        </div>

        <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-lg hover:shadow-xl transition-all">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500 dark:text-slate-400 mb-1">{t('Total de respostas geradas', 'Total replies generated', 'Total de respuestas generadas')}</p>
              <p className="text-3xl font-bold text-slate-900 dark:text-white">{totalResponsesGenerated}</p>
            </div>
            <div className="w-12 h-12 bg-emerald-100 dark:bg-emerald-900/30 rounded-xl flex items-center justify-center">
              <Activity className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
            </div>
          </div>
        </div>

        <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-lg hover:shadow-xl transition-all">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500 dark:text-slate-400 mb-1">{t('Taxa de resposta', 'Response rate', 'Tasa de respuesta')}</p>
              <p className="text-3xl font-bold text-slate-900 dark:text-white">{responseRate.toFixed(1)}%</p>
            </div>
            <div className="w-12 h-12 bg-amber-100 dark:bg-amber-900/30 rounded-xl flex items-center justify-center">
              <Star className="w-6 h-6 text-amber-700 dark:text-amber-400" />
            </div>
          </div>
        </div>

        <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-lg hover:shadow-xl transition-all">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500 dark:text-slate-400 mb-1">{t('Respostas pendentes de aprovação', 'Replies awaiting approval', 'Respuestas pendientes de aprobación')}</p>
              <p className="text-3xl font-bold text-slate-900 dark:text-white">{pendingApprovals}</p>
            </div>
            <div className="w-12 h-12 bg-orange-100 dark:bg-orange-900/30 rounded-xl flex items-center justify-center">
              <Activity className="w-6 h-6 text-orange-600 dark:text-orange-400" />
            </div>
          </div>
        </div>

        <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-lg hover:shadow-xl transition-all">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500 dark:text-slate-400 mb-1">{t('Créditos restantes este mês', 'Credits left this month', 'Créditos restantes este mes')}</p>
              <p className="text-3xl font-bold text-slate-900 dark:text-white">{creditsRemaining}</p>
            </div>
            <div className="w-12 h-12 bg-purple-100 dark:bg-purple-900/30 rounded-xl flex items-center justify-center">
              <CreditCard className="w-6 h-6 text-purple-600 dark:text-purple-400" />
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-6">
        <h3 className="mb-4 text-lg font-semibold text-slate-800 dark:text-white">{t('Avaliação média por plataforma', 'Average rating by platform', 'Valoración media por plataforma')}</h3>
        {Object.keys(averageRatingByPlatform).length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">{t('Sem avaliações suficientes para apresentar médias.', 'Not enough reviews to show averages.', 'No hay suficientes reseñas para mostrar medias.')}</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {Object.entries(averageRatingByPlatform).map(([platform, rating]) => (
              <div key={platform} className="flex items-center justify-between rounded-lg bg-slate-50 p-3 dark:bg-slate-800/50">
                <span className="font-medium capitalize text-slate-700 dark:text-slate-200">{platform}</span>
                <span className="font-bold text-amber-700 dark:text-amber-400">{Number(rating).toFixed(2)}★</span>
              </div>
            ))}
          </div>
        )}
      </div>

    </div>
  );
};

export default Dashboard;
