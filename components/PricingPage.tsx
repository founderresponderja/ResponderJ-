import React from 'react';
import { useLang, useT } from '../utils/i18n';
import { VIDEO_LIMITS } from '../shared/social-video';
import { Check, Loader2, Minus } from 'lucide-react';
import { PlanId } from '../types';
import { PLANS, PLAN_KEYS, formatPriceEur } from '../shared/plans';

interface PricingPageProps {
  isLoading?: boolean;
  onSelectPlan: (planId: PlanId) => void;
  error?: string | null;
}

// RJ-2.1: textos e preços vêm de shared/plans.ts (a mesma tabela que o servidor usa), na língua da app.
const plansFor = (lang: 'pt' | 'en' | 'es') => PLAN_KEYS.map((key) => {
  const m = PLANS[key].marketing;
  const text = lang === 'en' ? m.en : lang === 'es' ? m.es : m;
  return {
    id: key as PlanId,
    title: PLANS[key].label,
    priceLabel: formatPriceEur(PLANS[key].priceEur, lang),
    subtitle: text.subtitle,
    features: text.bullets,
    badge: text.badge,
    excluded: text.excluded ?? [],
    highlight: m.highlight ?? false,
  };
});

const PricingPage: React.FC<PricingPageProps> = ({ isLoading, onSelectPlan, error }) => {
  const t = useT();
  const plans = plansFor(useLang());
  const hasVideo = PLAN_KEYS.some((key) => PLANS[key].socialVideosPerMonth > 0);
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white flex items-center justify-center p-6">
      <div className="w-full max-w-6xl">
        <h1 className="text-3xl md:text-4xl font-bold text-center mb-3">{t('Escolha o seu plano', 'Choose your plan', 'Elija su plan')}</h1>
        <p className="text-center text-slate-500 dark:text-slate-400 mb-10">
          {t('Subscrição via Stripe. O plano Gratuito é para sempre e não pede cartão.', 'Subscription via Stripe. The Free plan is forever and needs no card.', 'Suscripción vía Stripe. El plan Gratis es para siempre y no pide tarjeta.')}
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {plans.map((plan) => (
            <div
              key={plan.id}
              className={`rounded-2xl p-6 border bg-white dark:bg-slate-900 shadow-sm ${
                plan.highlight ? 'border-brand-500 shadow-lg' : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              {/* h2: logo a seguir ao h1 «Escolha o seu plano» (sem saltar níveis). */}
              <h2 className="text-lg font-bold mb-2 flex items-center gap-2">
                {plan.title}
                {plan.badge && <span className="rounded-full bg-amber-100 dark:bg-amber-900/40 px-2 py-0.5 text-xs text-amber-800 dark:text-amber-200">{plan.badge}</span>}
              </h2>
              <p className="text-2xl font-extrabold mb-1">{plan.priceLabel}</p>
              <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">{plan.subtitle}</p>
              <ul className="space-y-2 mb-6">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex items-center gap-2 text-sm">
                    <Check size={16} className="text-brand-600" /> {feature}
                  </li>
                ))}
                {/* RJ-13.7: o que o plano não inclui, para não haver surpresas (maqueta aprovada a 21/12/2026). */}
                {plan.excluded.map((item) => (
                  <li key={item} className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                    <Minus size={16} aria-hidden="true" />
                    <span><span className="sr-only">{t('Não inclui:', 'Not included:', 'No incluye:')} </span>{item}</span>
                  </li>
                ))}
              </ul>
              <button
                onClick={() => onSelectPlan(plan.id)}
                disabled={isLoading}
                aria-label={isLoading ? undefined : `${t('Selecionar plano', 'Select plan', 'Seleccionar plan')} ${plan.title}`}
                className="w-full bg-brand-600 hover:bg-brand-700 text-white font-bold py-2.5 rounded-xl transition-colors disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {isLoading ? <><Loader2 size={16} className="animate-spin" /> {t('A processar…', 'Processing…', 'Procesando…')}</> : t('Selecionar plano', 'Select plan', 'Seleccionar plan')}
              </button>
            </div>
          ))}
        </div>

        {hasVideo && (
          <p className="mt-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 text-sm text-slate-600 dark:text-slate-300">
            <strong>{t('Vídeo com IA:', 'AI video:', 'Vídeo con IA:')}</strong>{' '}
            {t(
              `cerca de ${VIDEO_LIMITS.totalSeconds} segundos, ${VIDEO_LIMITS.resolution}, vertical (9:16) ou horizontal (16:9), com som ambiente e sem voz, para Instagram, TikTok e Facebook. Cada vídeo gasta ${VIDEO_LIMITS.cost} das gerações do mês; um vídeo que falha não gasta nada.`,
              `about ${VIDEO_LIMITS.totalSeconds} seconds, ${VIDEO_LIMITS.resolution}, vertical (9:16) or horizontal (16:9), with ambient sound and no voice, for Instagram, TikTok and Facebook. Each video uses ${VIDEO_LIMITS.cost} of the month's generations; a video that fails uses nothing.`,
              `unos ${VIDEO_LIMITS.totalSeconds} segundos, ${VIDEO_LIMITS.resolution}, vertical (9:16) u horizontal (16:9), con sonido ambiente y sin voz, para Instagram, TikTok y Facebook. Cada vídeo gasta ${VIDEO_LIMITS.cost} de las generaciones del mes; un vídeo que falla no gasta nada.`,
            )}
          </p>
        )}

        {error ? (
          <p role="alert" className="text-red-600 dark:text-red-400 text-sm mt-4 text-center">{error}</p>
        ) : null}
      </div>
    </div>
  );
};

export default PricingPage;
