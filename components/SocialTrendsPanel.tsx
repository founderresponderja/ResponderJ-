// Social · Ideias em tendência (maqueta aprovada pelo Luís a 08/12/2026: Social-tendencias-musica-maqueta.png).
// A IA pesquisa no Google o que está a dar esta semana; «Usar esta ideia» preenche a caixa da ideia.
// Não gasta gerações; no plano gratuito, 3 pesquisas. Servidor: POST /api/social/trends.
import React, { useState } from 'react';
import { useT, useLang } from '../utils/i18n';
import { Loader2, Search, Sparkles, ExternalLink } from 'lucide-react';
import { notifyError } from '../utils/notify';
import { COUNTRY_NAMES, TREND_COUNTRIES, type Trend, type TrendSource } from '../shared/social-trends';

type Network = 'linkedin' | 'twitter' | 'instagram' | 'facebook' | 'tiktok';
const NETWORKS: [Network, string][] = [['instagram', 'Instagram'], ['facebook', 'Facebook'], ['tiktok', 'TikTok'], ['linkedin', 'LinkedIn'], ['twitter', 'X']];

interface Props {
  api: (path: string, init?: RequestInit) => Promise<any>;
  language: string;
  establishmentId: number | null;
  /** Pesquisas que restam no plano gratuito (-1 = sem limite); null enquanto carrega. */
  remaining: number | null;
  onUsed: () => void;
  onUseIdea: (text: string) => void;
  onGoToPlans?: () => void;
}

interface Found { trends: Trend[]; sources: TrendSource[]; queries: string[]; searchSuggestions: string }

const SocialTrendsPanel: React.FC<Props> = ({ api, language, establishmentId, remaining, onUsed, onUseIdea, onGoToPlans }) => {
  const t = useT();
  const lang = useLang();
  const ui = (['pt', 'en', 'es'].includes(lang) ? lang : 'pt') as 'pt' | 'en' | 'es';
  const [network, setNetwork] = useState<Network>('instagram');
  const [sector, setSector] = useState('');
  const [country, setCountry] = useState<string>('PT');
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<Found | null>(null);
  const out = remaining === 0;

  const KIND: Record<string, string> = {
    week: t('Esta semana', 'This week', 'Esta semana'),
    rising: t('A crescer', 'Rising', 'En aumento'),
    format: t('Formato', 'Format', 'Formato'),
    date: t('Data', 'Date', 'Fecha'),
  };

  const search = async () => {
    setBusy(true);
    // Sem resultados antigos ao lado de um erro (nem «3 tendências encontradas» para o leitor de ecrã).
    setFound(null);
    try {
      const data = await api('/api/social/trends', { method: 'POST', body: JSON.stringify({ network, sector, country, language, establishmentId }) });
      setFound(data);
    } catch (e: any) {
      notifyError(e?.message || t('Não foi possível procurar tendências.', 'Could not search for trends.', 'No se pudieron buscar tendencias.'));
    } finally {
      setBusy(false);
      onUsed();
    }
  };

  const select = 'rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 text-xs';
  return (
    <section aria-labelledby="trends-title" className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
      <div className="flex flex-wrap items-end gap-2.5 justify-between">
        <div className="flex flex-wrap items-end gap-2.5">
          <h3 id="trends-title" className="text-sm font-semibold flex items-center gap-1.5 self-center"><Sparkles size={16} className="text-brand-600" aria-hidden /> {t('Ideias em tendência', 'Trending ideas', 'Ideas en tendencia')}</h3>
          <label className="text-[11px] text-slate-500">{t('Rede', 'Network', 'Red')}
            <select value={network} onChange={(e) => setNetwork(e.target.value as Network)} className={`${select} block mt-0.5`}>
              {NETWORKS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
            </select>
          </label>
          <label className="text-[11px] text-slate-500">{t('Setor (opcional)', 'Sector (optional)', 'Sector (opcional)')}
            <input value={sector} maxLength={60} onChange={(e) => setSector(e.target.value)} placeholder={t('o do perfil do negócio', 'from the business profile', 'el del perfil del negocio')} className={`${select} block mt-0.5 w-44`} />
          </label>
          <label className="text-[11px] text-slate-500">{t('Onde', 'Where', 'Dónde')}
            <select value={country} onChange={(e) => setCountry(e.target.value)} className={`${select} block mt-0.5`}>
              {TREND_COUNTRIES.map((c) => <option key={c} value={c}>{COUNTRY_NAMES[c][ui]}</option>)}
            </select>
          </label>
        </div>
        <button type="button" onClick={search} disabled={busy || out}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-600 text-white text-xs font-semibold disabled:opacity-50">
          {busy ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Search size={14} aria-hidden />} {t('Procurar tendências · grátis', 'Find trends · free', 'Buscar tendencias · gratis')}
        </button>
      </div>
      <p className="text-[11px] text-slate-500 mt-2">
        {t('A IA pesquisa no Google notícias, datas e temas desta semana. As tendências mudam depressa: confirme antes de publicar.', 'The AI searches Google for this week\'s news, dates and topics. Trends change fast: check before posting.', 'La IA busca en Google noticias, fechas y temas de esta semana. Las tendencias cambian rápido: compruébelo antes de publicar.')}
        {remaining !== null && remaining >= 0 && ` ${remaining === 1
          ? t('No plano gratuito resta 1 pesquisa.', '1 search left on the free plan.', 'En el plan gratuito queda 1 búsqueda.')
          : t(`No plano gratuito restam ${remaining} pesquisas.`, `${remaining} searches left on the free plan.`, `En el plan gratuito quedan ${remaining} búsquedas.`)}`}
      </p>
      {out && (
        <p className="text-xs text-slate-600 dark:text-slate-300 mt-2">
          {t('Já usou as 3 pesquisas do plano gratuito. Nos planos pagos não há limite.', 'You have used the 3 free-plan searches. Paid plans have no limit.', 'Ya ha usado las 3 búsquedas del plan gratuito. En los planes de pago no hay límite.')}
          {onGoToPlans && <button type="button" onClick={onGoToPlans} className="ml-2 underline font-semibold text-brand-700">{t('Ver planos', 'See plans', 'Ver planes')}</button>}
        </p>
      )}
      {/* Zona de avisos sempre presente: os leitores de ecrã só anunciam mudanças em zonas que já existiam. */}
      <p className="sr-only" aria-live="polite">
        {busy ? t('A procurar tendências…', 'Searching for trends…', 'Buscando tendencias…')
          : found ? t(`${found.trends.length} tendências encontradas.`, `${found.trends.length} trends found.`, `${found.trends.length} tendencias encontradas.`) : ''}
      </p>
      {found && (
        <div>
          <ul className="grid md:grid-cols-3 gap-3 mt-3">
            {found.trends.map((tr, i) => (
              <li key={i} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex flex-col gap-1.5">
                <span className="w-fit rounded-full bg-brand-50 text-brand-700 px-2 py-0.5 text-[10px] font-bold">{KIND[tr.kind] || KIND.week}</span>
                <h4 className="text-sm font-semibold leading-snug">{tr.title}</h4>
                {tr.why && <p className="text-[11px] text-slate-500">{tr.why}</p>}
                <p className="text-xs"><strong>{t('Ideia de post:', 'Post idea:', 'Idea de post:')}</strong> «{tr.postIdea}»</p>
                <button type="button" onClick={() => onUseIdea(tr.postIdea)}
                  className="mt-auto w-fit px-2.5 py-1 rounded-lg border border-brand-600 text-brand-700 dark:text-brand-300 text-xs font-semibold hover:bg-brand-50 dark:hover:bg-brand-900/30">
                  {t('Usar esta ideia', 'Use this idea', 'Usar esta idea')}<span className="sr-only">: {tr.title}</span>
                </button>
              </li>
            ))}
          </ul>
          {found.sources.length > 0 && (
            <div className="mt-3 text-[11px] text-slate-500">
              <strong>{t('Fontes:', 'Sources:', 'Fuentes:')}</strong>{' '}
              {found.sources.map((s, i) => (
                <React.Fragment key={s.url}>{i > 0 && ' · '}<a href={s.url} target="_blank" rel="noopener noreferrer" className="underline text-brand-700 inline-flex items-center gap-0.5">{s.title}<ExternalLink size={10} aria-hidden /><span className="sr-only"> {t('(abre noutro separador)', '(opens in a new tab)', '(se abre en otra pestaña)')}</span></a></React.Fragment>
              ))}
            </div>
          )}
          {found.searchSuggestions ? (
            // A Google obriga a mostrar as sugestões de pesquisa tal como vêm: numa moldura isolada, sem scripts;
            // as ligações abrem num separador novo (a Google não abre dentro de molduras).
            <iframe title={t('Pesquisas Google usadas', 'Google searches used', 'Búsquedas de Google usadas')} srcDoc={`<base target="_blank">${found.searchSuggestions}`}
              sandbox="allow-popups allow-popups-to-escape-sandbox" className="mt-3 w-full h-16 border-0 rounded-lg bg-slate-50" />
          ) : found.queries.length > 0 && (
            <p className="mt-3 text-[11px] text-slate-500"><strong>{t('Pesquisas Google usadas:', 'Google searches used:', 'Búsquedas de Google usadas:')}</strong> {found.queries.join(' · ')}</p>
          )}
        </div>
      )}
    </section>
  );
};

export default SocialTrendsPanel;
