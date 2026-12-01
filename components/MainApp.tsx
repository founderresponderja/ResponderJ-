
import React, { useState, useEffect, Suspense, lazy, useMemo, useCallback, useRef } from 'react';
import { useClerk, useAuth, useUser } from '@clerk/clerk-react';
import { LangProvider, greetingName, pick } from '../utils/i18n';
import { PLANS } from '../shared/plans';
import { 
  MessageSquareText,
  LayoutDashboard,
  List,
  LogOut,
  Sun,
  Moon,
  CreditCard,
  Activity,
  Store,
  Bot,
  Coins,
  Crown,
  History,
  ArrowRight,
  Menu,
  Users,
  Building2,
  Lock,
  Inbox as InboxIcon,
  ShieldCheck,
  Bug,
  MessageSquareWarning,
  QrCode,
  Puzzle,
  Megaphone,
} from 'lucide-react';

import InboxPage from './Inbox';
import ReviewForm from './ReviewForm';
import ResponseCard from './ResponseCard';
import AssistantTip from './AssistantTip';
import { Logo } from './Logo';
import { useGenerateResponse } from '../services/geminiService';
import { useResponseActions } from '../hooks/useResponseActions';
import UpgradeModal from './UpgradeModal';
import { PLAN_CAPABILITIES, normalizePlan } from '../shared/planCapabilities';
import { processReplitPayment } from '../services/paymentService';
import { ReviewData } from '../types';
import { translations, Language } from '../utils/translations';
import { Theme } from '../App';
import { useSubscription } from '../hooks/useSubscription';

// Lazy load heavy tab components
const Dashboard = lazy(() => import('./Dashboard'));
const PlatformList = lazy(() => import('./PlatformList'));
const BillingPage = lazy(() => import('./BillingPage'));
const BusinessProfilePage = lazy(() => import('./BusinessProfilePage'));
const PrivacyDataPage = lazy(() => import('./PrivacyDataPage'));
const ComplaintsPage = lazy(() => import('./ComplaintsPage'));
const SocialPage = lazy(() => import('./SocialPage'));
const AIVisibilityPanel = lazy(() => import('./AIVisibilityPanel'));
const ReviewRequestsPage = lazy(() => import('./ReviewRequestsPage'));
const ExtensionPage = lazy(() => import('./ExtensionPage'));
const ReportIssueModal = lazy(() => import('./ReportIssueModal'));
// RJ-5.3: CRM retirado da app de cliente (ideia futura). Equipa ligada ao plano Agência.
const AgencyTeamManagement = lazy(() => import('./AgencyTeamManagement'));
const AgencyOverviewPage = lazy(() => import('./AgencyOverviewPage'));
const AgencyClientsManager = lazy(() => import('./AgencyClientsManager'));

type AgencyClient = {
  id: number;
  name: string;
  logoUrl?: string | null;
  type?: string | null;
  brandTone?: string | null;
  responseGuidelines?: string | null;
  platformIds?: string[] | null;
  connectedPlatforms?: string[];
};

interface MainAppProps {
  onLogout: () => void;
  onNavigateToAdmin?: () => void;
  lang: Language;
  setLang: (l: Language) => void;
  theme: Theme;
  toggleTheme: () => void;
  onNavigateToPrivacy: () => void;
  onNavigateToTerms?: () => void;
  isTrialActive?: boolean;
  trialDaysRemaining?: number;
  trialResponsesUsed?: number;
  trialLimit?: number;
  onTrialResponseUsed?: () => Promise<void> | void;
}

// Internal Skeleton for Tabs
const TabSkeleton = () => (
  <div className="space-y-6 animate-fade-in w-full">
    <div className="h-8 w-64 skeleton rounded-lg"></div>
    <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
      {[1, 2, 3, 4].map(i => <div key={i} className="h-32 skeleton rounded-xl"></div>)}
    </div>
    <div className="h-96 w-full skeleton rounded-xl"></div>
  </div>
);

const MainApp: React.FC<MainAppProps> = ({ 
  onLogout, 
  onNavigateToAdmin, 
  lang, 
  setLang, 
  theme, 
  toggleTheme, 
  onNavigateToPrivacy,
  onNavigateToTerms,
  isTrialActive = false,
  trialDaysRemaining = 0,
  trialResponsesUsed = 0,
  trialLimit = 10,
  onTrialResponseUsed
}) => {
  const { signOut } = useClerk();
  const { user: clerkUser } = useUser();
  const accountEmail = clerkUser?.primaryEmailAddress?.emailAddress || '';
  const helloName = greetingName(clerkUser?.firstName, clerkUser?.fullName, accountEmail);
  const { getToken } = useAuth();
  const generateResponse = useGenerateResponse();
  const [statsTab, setStatsTab] = useState<'reviews' | 'ai'>('reviews');
  const [activeTab, setActiveTab] = useState<'overview' | 'inbox' | 'generate' | 'analytics' | 'platforms' | 'pricing' | 'business-profile' | 'crm' | 'social-manager' | 'team' | 'agency' | 'privacy' | 'complaints' | 'review-requests' | 'extension' | 'social'>('overview');
  const [reportOpen, setReportOpen] = useState(false); // RJ-5.6
  const [currentReview, setCurrentReview] = useState<ReviewData | null>(null);
  const [history, setHistory] = useState<ReviewData[]>([]);
  const [agencyClients, setAgencyClients] = useState<AgencyClient[]>([]);
  // RJ-5.8: o negócio escolhido fica guardado neste navegador.
  const SELECTED_CLIENT_KEY = 'responderja_selected_client';
  const [storedClientId, setSelectedClientId] = useState<number | null>(() => {
    try { const v = localStorage.getItem(SELECTED_CLIENT_KEY); return v ? Number(v) || null : null; } catch { return null; }
  });
  useEffect(() => {
    try { if (storedClientId) localStorage.setItem(SELECTED_CLIENT_KEY, String(storedClientId)); } catch { /* sem armazenamento */ }
  }, [storedClientId]);
  // Só vale um negócio da lista desta conta (Agência). Noutra conta no mesmo navegador, ou noutro
  // plano, o valor guardado é ignorado e o servidor usa o negócio principal.
  const selectedClientId = agencyClients.some((c) => c.id === storedClientId) ? storedClientId : null;
  const [agencyOverview, setAgencyOverview] = useState<Array<{
    clientId: number;
    clientName: string;
    logoUrl?: string | null;
    pendingReviews: number;
    averageRating: number;
    responsesThisWeek: number;
    connectedPlatforms: string[];
  }>>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  
  // Subscription state vem do hook useSubscription (Fase 4.3b parte 2).
  // Não há mais useState local nem localStorage — fonte única de verdade na BD.
  const subscription = useSubscription();

  const { accept, discard, regenerate, isWorking: isActionWorking } = useResponseActions({
    onSuccess: () => subscription.refresh(),
  });

  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [upgradeModalMessage, setUpgradeModalMessage] = useState(() => pick(lang, 'Mude de plano para usar esta funcionalidade.', 'Change plan to use this feature.', 'Cambie de plan para usar esta función.'));
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);

  // Persistence hooks optimized
  useEffect(() => {
    const savedHistory = localStorage.getItem(`responderja_history_${selectedClientId ?? 'default'}`);
    if (savedHistory) {
      try {
        const hydrated = JSON.parse(savedHistory).map((item: any) => ({
            ...item, createdAt: new Date(item.createdAt)
        }));
        setHistory(hydrated);
      } catch (e) { console.error(e); }
    } else {
      setHistory([]);
    }
  }, [selectedClientId]);

  useEffect(() => {
    localStorage.setItem(`responderja_history_${selectedClientId ?? 'default'}`, JSON.stringify(history));
  }, [history, selectedClientId]);

  const t = translations[lang].app;
  const nav = translations[lang].nav;
  const normalizedPlan = normalizePlan(subscription.planId);
  const planCapabilities = PLAN_CAPABILITIES[normalizedPlan];
  const isAgencyPlan = planCapabilities.hasClientManagement;
  // RJ-5.5: membro da equipa a trabalhar na conta da agência. Pagamentos são do dono;
  // a gestão da equipa é do dono e dos administradores. O servidor já bloqueava; o ecrã também.
  const teamMember = subscription.teamMember || null;

  // RJ-5.7: a Sofia pode abrir separadores (só os que este perfil vê).
  useEffect(() => {
    const allowed = new Set(['overview', 'inbox', 'analytics', 'platforms', 'business-profile', 'privacy', 'social']);
    const onNav = (e: any) => {
      const d = e?.detail || {};
      if (d.view !== 'app') return;
      const ok = allowed.has(d.tab)
        || (d.tab === 'pricing' && !teamMember)
        || ((d.tab === 'agency') && planCapabilities.hasClientManagement)
        || (d.tab === 'team' && planCapabilities.hasClientManagement && (!teamMember || teamMember.role === 'admin'));
      if (ok) setActiveTab(d.tab);
    };
    window.addEventListener('sofia:navigate', onNav);
    return () => window.removeEventListener('sofia:navigate', onNav);
  }, [teamMember, planCapabilities.hasClientManagement]);
  const canSeeBilling = !teamMember;
  const canManageTeam = !teamMember || teamMember.role === 'admin';

  useEffect(() => {
    const path = window.location.pathname.toLowerCase();
    if (path === '/agency') setActiveTab('agency');
    if (path === '/reclamacoes') setActiveTab('complaints'); // RJ-13.2: ligação dos avisos de prazo
  }, []);

  // RJ-5.8: carrega os negócios; mantém o escolhido se ainda existir, senão passa ao primeiro.
  const loadAgencyData = useCallback(async (preferId?: number | null) => {
    if (!isAgencyPlan) return;
    try {
      const [clientsRes, overviewRes] = await Promise.all([
        fetch('/api/agency/clients'),
        fetch('/api/agency/overview'),
      ]);
      if (clientsRes.ok) {
        const clients: AgencyClient[] = (await clientsRes.json()) || [];
        setAgencyClients(clients);
        setSelectedClientId((prev) => {
          const ids = clients.map((c) => c.id);
          if (preferId && ids.includes(preferId)) return preferId;
          if (prev && ids.includes(prev)) return prev;
          return ids[0] ?? null;
        });
      }
      if (overviewRes.ok) {
        const overview = await overviewRes.json();
        setAgencyOverview(overview.clients || []);
      }
    } catch (error) {
      console.error('Erro ao carregar dados de agência:', error);
    }
  }, [isAgencyPlan]);

  useEffect(() => { loadAgencyData(); }, [loadAgencyData]);

  // Memoized stats to prevent re-calculations on re-renders
  const { creditLimit, creditsLeft, usagePercentage } = useMemo(() => {
    const limitFromPlan = planCapabilities.maxResponses;
    const limit = limitFromPlan < 0 ? Number.MAX_SAFE_INTEGER : limitFromPlan;
    // creditsLeft vem directamente do hook (subscription.creditsRemaining)
    // — é o saldo real na BD, não calculado.
    const left = subscription.creditsRemaining ?? 0;
    const used = subscription.creditsUsedThisPeriod ?? 0;
    return {
      creditLimit: limit,
      creditsLeft: left,
      usagePercentage: limit === Number.MAX_SAFE_INTEGER ? 0 : Math.min((used / limit) * 100, 100)
    };
  }, [subscription, planCapabilities]);

  const handleGenerate = async (data: Omit<ReviewData, 'id' | 'createdAt'>) => {
    if (isTrialActive && trialResponsesUsed >= trialLimit) {
      setError(tr('Já usou as 10 respostas do período experimental. Escolha um plano para continuar.', 'You have used the 10 trial replies. Choose a plan to continue.', 'Ya ha usado las 10 respuestas del periodo de prueba. Elija un plan para continuar.'));
      setShowUpgradeModal(true);
      return;
    }

    if (subscription.creditsRemaining <= 0 && subscription.creditsTotal !== -1) {
        setShowUpgradeModal(true);
        return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const selectedClient = agencyClients.find((c) => c.id === selectedClientId);
      const businessContext = selectedClient ? {
        businessName: selectedClient.name,
        businessType: selectedClient.type || undefined,
        location: '',
        localSeoKeywords: selectedClient.platformIds || [],
      } : undefined;
      const result = await generateResponse({ ...data, id: 'temp', createdAt: new Date() }, businessContext);
      const finishedReview: ReviewData = {
        ...data, id: Date.now().toString(), createdAt: new Date(), isFavorite: false,
        generatedResponse: result.response, sentiment: result.sentiment, keywords: result.keywords,
        establishmentId: selectedClientId || undefined,
        establishmentName: selectedClient?.name,
        responseId: result.id,
        approvalStatus: result.approvalStatus || 'pending',
        attemptsCount: result.attemptsCount || 1,
      };
      setCurrentReview(finishedReview);
      setHistory(prev => [finishedReview, ...prev]);
      if (isTrialActive && onTrialResponseUsed) {
        await onTrialResponseUsed();
      }
    } catch (err: any) {
      setError(err.message || "Erro ao gerar resposta.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleAccept = async (responseText?: string) => {
    if (!currentReview?.responseId) return;
    const data = await accept(currentReview.responseId, responseText);
    if (data) {
      setCurrentReview({
        ...currentReview,
        approvalStatus: data.approvalStatus,
        generatedResponse: responseText || currentReview.generatedResponse,
      });
    }
  };

  const handleDiscard = async () => {
    if (!currentReview?.responseId) return;
    const data = await discard(currentReview.responseId);
    if (data) {
      setCurrentReview(null);
    }
  };

  const handleRegenerate = async () => {
    if (!currentReview?.responseId) return;
    const data = await regenerate(currentReview.responseId);
    if (data) {
      setCurrentReview({
        ...currentReview,
        generatedResponse: data.responseText || currentReview.generatedResponse,
        attemptsCount: data.attemptsCount || (currentReview.attemptsCount || 1) + 1,
      });
    }
  };

  const handleGenerateFromReview = async (review: ReviewData) => {
    await handleGenerate({
      platform: review.platform,
      customerName: review.customerName,
      rating: review.rating,
      reviewText: review.reviewText,
      tone: review.tone,
      language: review.language,
      extraInstructions: review.extraInstructions,
      responseType: review.responseType,
    });
    setActiveTab('generate');
  };

  const openUpgradeModal = (description: string) => {
    setUpgradeModalMessage(description);
    setShowUpgradeModal(true);
  };

  const tr = (pt: string, en: string, es: string) => pick(lang, pt, en, es);

  // O menu lateral perdia a posição: o NavButton era um componente novo em cada render, por isso
  // todos os botões eram desmontados e voltavam a ser montados, e a lista fazia scroll para o topo.
  // Agora o componente é sempre o mesmo e lê o estado atual por uma referência.
  const navState = useRef({ activeTab, setActiveTab, openUpgradeModal: (_: string) => {}, setIsMobileMenuOpen, lockedMessage: '' });
  navState.current = {
    activeTab, setActiveTab, openUpgradeModal: (m: string) => openUpgradeModal(m), setIsMobileMenuOpen,
    lockedMessage: tr('O seu plano não inclui esta funcionalidade.', 'Your plan does not include this feature.', 'Su plan no incluye esta función.'),
  };
  const NavButton = useMemo(() => function NavButton({ tab, icon: Icon, label, onClick, locked = false, badge }: { tab?: typeof activeTab, icon: any, label: string, onClick?: () => void, locked?: boolean, badge?: string }) {
    const { activeTab, setActiveTab, openUpgradeModal, setIsMobileMenuOpen, lockedMessage } = navState.current;
    return (
    <button
      aria-current={activeTab === tab && !onClick && !locked ? 'page' : undefined}
      onClick={() => {
        if (locked) {
          openUpgradeModal(lockedMessage);
          return;
        }
        if (onClick) onClick();
        else if (tab) setActiveTab(tab);
        setIsMobileMenuOpen(false);
      }}
      className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm font-medium transition-all duration-150 group relative ${
        activeTab === tab && !onClick && !locked
          ? 'bg-brand-50 dark:bg-brand-900/30 text-brand-700 dark:text-brand-300' 
          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
      }`}
    >
      {activeTab === tab && !onClick && !locked && (
        <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-6 bg-brand-500 rounded-r-full" />
      )}
      <Icon size={18} className={`${activeTab === tab ? 'scale-110 text-brand-600' : 'group-hover:scale-105'}`} />
      {label}
      {badge && !locked && <span className="ml-auto text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800">{badge}</span>}
      {locked && <Lock size={14} className="ml-auto text-amber-500" />}
    </button>
    );
  }, []);

  const handleLogout = async () => {
    await signOut();
    onLogout();
  };

  return (
    <LangProvider lang={lang}>
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans flex overflow-hidden">
      
      {/* Sidebar optimized for repaint */}
      <aside className={`fixed inset-y-0 left-0 z-50 w-64 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border-r border-slate-200 dark:border-slate-800 flex flex-col transform transition-transform duration-200 ease-in-out md:translate-x-0 ${isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="p-6 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2 mb-1">
            <Logo className="w-8 h-8 text-brand-600" />
            <h1 className="text-xl font-bold tracking-tight">Responder Já</h1>
          </div>
          {/* Pedido do Luís a 30/11/2026: mostrar sempre com que conta se está a trabalhar. */}
          <div className="mt-4 rounded-lg bg-brand-50 dark:bg-brand-900/30 px-3 py-2" aria-label={tr('Conta em uso', 'Account in use', 'Cuenta en uso')}>
            <p className="text-sm font-semibold text-brand-800 dark:text-brand-200 truncate">
              {helloName ? tr(`Olá, ${helloName}`, `Hello, ${helloName}`, `Hola, ${helloName}`) : tr('Olá', 'Hello', 'Hola')}
            </p>
            {accountEmail && <p className="text-xs text-slate-600 dark:text-slate-400 truncate" title={accountEmail}>{accountEmail}</p>}
          </div>
        </div>

        <div className="flex-1 py-4 px-3 space-y-1 overflow-y-auto scrollbar-hide">
          <NavButton tab="overview" icon={LayoutDashboard} label={nav.menu.overview} />
          <NavButton tab="inbox" icon={InboxIcon} label={nav.menu.inbox} />
          <NavButton tab="complaints" icon={MessageSquareWarning} label={tr('Reclamações', 'Complaints', 'Reclamaciones')} />
          <NavButton tab="review-requests" icon={QrCode} label={tr('Pedir avaliações', 'Request reviews', 'Pedir reseñas')} />
          <NavButton tab="social" icon={Megaphone} label={tr('Redes sociais', 'Social media', 'Redes sociales')} badge={tr('Novo', 'New', 'Nuevo')} />
          {/* TODO: remove after Inbox proves stable */}
          {/* <NavButton tab="generate" icon={MessageSquareText} label={nav.menu.generate} /> */}
          <NavButton tab="analytics" icon={Activity} label={nav.menu.dashboard} locked={!planCapabilities.hasAnalytics} />
          <NavButton tab="business-profile" icon={Store} label={nav.menu.profile} />
          <NavButton tab="platforms" icon={List} label={nav.menu.platforms} />
          {isAgencyPlan && <NavButton tab="agency" icon={Building2} label={tr('Agência', 'Agency', 'Agencia')} />}
          {isAgencyPlan && canManageTeam && <NavButton tab="team" icon={Users} label={tr('Equipa', 'Team', 'Equipo')} />}
          {canSeeBilling && <NavButton tab="pricing" icon={CreditCard} label={nav.menu.plans} />}
          <NavButton tab="extension" icon={Puzzle} label={tr('Extensão de Chrome', 'Chrome extension', 'Extensión de Chrome')} />
          <NavButton tab="privacy" icon={ShieldCheck} label={tr('Privacidade e dados', 'Privacy and data', 'Privacidad y datos')} />
          <NavButton icon={Bug} label={tr('Reportar um erro', 'Report a problem', 'Informar de un error')} onClick={() => setReportOpen(true)} />
        </div>

        <div className="p-4 bg-slate-50/50 dark:bg-slate-900/50 border-t border-slate-200 dark:border-slate-800">
             <div className="mb-4">
                <div className="flex justify-between text-[10px] font-bold text-slate-500 uppercase mb-1.5 px-1">
                    <span>{nav.usage}</span>
                    <span>{subscription.creditsUsedThisPeriod}/{creditLimit}</span>
                </div>
                <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div className="h-full bg-brand-500 transition-all duration-500" style={{ width: `${usagePercentage}%` }}></div>
                </div>
             </div>

             <div className="flex items-center justify-between gap-2">
                <button aria-label={theme === 'light' ? tr('Mudar para o modo escuro', 'Switch to dark mode', 'Cambiar al modo oscuro') : tr('Mudar para o modo claro', 'Switch to light mode', 'Cambiar al modo claro')} onClick={toggleTheme} className="p-2 text-slate-500 hover:bg-white dark:hover:bg-slate-800 rounded-lg transition-colors">
                    {theme === 'light' ? <Moon size={16}/> : <Sun size={16} />}
                </button>
                <div className="flex gap-1 bg-slate-200/50 dark:bg-slate-800/50 p-1 rounded-lg">
                    {(['pt', 'en', 'es'] as Language[]).map((l) => (
                        <button key={l} onClick={() => setLang(l as Language)} className={`text-[10px] font-bold px-2 py-1 rounded ${lang === l ? 'bg-white dark:bg-slate-700 shadow-sm' : 'text-slate-500'}`}>
                            {l.toUpperCase()}
                        </button>
                    ))}
                </div>
                <button aria-label={tr('Sair da conta', 'Sign out', 'Cerrar sesión')} onClick={handleLogout} className="p-2 text-slate-500 hover:text-red-500 transition-colors">
                    <LogOut size={16} />
                </button>
             </div>
        </div>
      </aside>

      <div className="flex-1 md:ml-64 flex flex-col min-h-screen">
        <header className="md:hidden flex items-center justify-between p-4 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 sticky top-0 z-40">
            <button aria-label={tr('Abrir o menu', 'Open the menu', 'Abrir el menú')} onClick={() => setIsMobileMenuOpen(true)} className="p-2"><Menu size={20} /></button>
            <div className="flex items-center gap-2"><Logo size={20} /><span className="font-bold">Responder Já</span></div>
            <div className="w-10"></div>
        </header>

        <main className="flex-1 p-4 md:p-8 max-w-7xl mx-auto w-full overflow-y-auto">
          {/* Banner Trial sem créditos — Fase 4.3c */}
          {subscription.isTrialing && subscription.creditsRemaining <= 0 && (
            <div
              role="alert"
              className="sticky top-0 z-30 mb-6 -mx-4 md:-mx-8 px-4 md:px-8 py-3 bg-gradient-to-r from-brand-600 to-indigo-700 text-white shadow-md"
            >
              <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="text-xl shrink-0" aria-hidden="true">🎯</span>
                  <div className="text-sm leading-snug">
                    <strong className="font-semibold">
                      {tr(`Já usaste todas as ${subscription.creditsTotal} respostas do período experimental.`, `You have used all ${subscription.creditsTotal} replies of the trial.`, `Has usado las ${subscription.creditsTotal} respuestas del periodo de prueba.`)}
                    </strong>
                    <span className="block opacity-90">
                      {subscription.daysUntilPeriodEnd && subscription.daysUntilPeriodEnd > 0
                        ? tr(`Tem ${subscription.daysUntilPeriodEnd} ${subscription.daysUntilPeriodEnd === 1 ? 'dia' : 'dias'} para experimentar o resto da app.`, `You have ${subscription.daysUntilPeriodEnd} ${subscription.daysUntilPeriodEnd === 1 ? 'day' : 'days'} to try the rest of the app.`, `Tienes ${subscription.daysUntilPeriodEnd} ${subscription.daysUntilPeriodEnd === 1 ? 'día' : 'días'} para probar el resto de la app.`)
                        : tr('O período experimental está prestes a terminar.', 'The trial is about to end.', 'El periodo de prueba está a punto de terminar.')}
                    </span>
                  </div>
                </div>
                <button
                  onClick={() => setActiveTab('pricing')}
                  className="self-start sm:self-auto bg-white text-brand-700 hover:bg-brand-50 transition-colors px-4 py-2 rounded-lg text-sm font-semibold whitespace-nowrap shadow-sm"
                >
                  {tr('Ver planos →', 'See plans →', 'Ver planes →')}
                </button>
              </div>
            </div>
          )}
          {isAgencyPlan && (
            <div className="mb-4 flex items-center justify-end">
              <div className="flex items-center gap-2 text-sm">
                <span className="text-slate-500 dark:text-slate-400">{tr('Negócio:', 'Business:', 'Negocio:')}</span>
                <select
                  value={selectedClientId || ''}
                  onChange={(e) => setSelectedClientId(e.target.value ? Number(e.target.value) : null)}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  {agencyClients.map((client) => (
                    <option key={client.id} value={client.id}>{client.name}</option>
                  ))}
                </select>
                <button
                  onClick={() => setActiveTab('agency')}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {canManageTeam ? tr('Gerir negócios', 'Manage businesses', 'Gestionar negocios') : tr('Ver negócios', 'View businesses', 'Ver negocios')}
                </button>
              </div>
            </div>
          )}
          <Suspense fallback={<TabSkeleton />}>
            <div key={activeTab} className="animate-fade-in">
              {isTrialActive && (
                <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-900/20 dark:border-amber-800 px-4 py-3">
                  <p className="text-sm font-medium text-amber-900 dark:text-amber-200">
                    {tr(`${trialDaysRemaining} dias restantes do período experimental (${trialResponsesUsed}/${trialLimit} respostas usadas)`, `${trialDaysRemaining} days left in your trial (${trialResponsesUsed}/${trialLimit} replies used)`, `${trialDaysRemaining} días restantes del periodo de prueba (${trialResponsesUsed}/${trialLimit} respuestas usadas)`)}
                  </p>
                </div>
              )}

              {activeTab === 'overview' && (
                <div className="space-y-8">
                  <div className="bg-gradient-to-br from-brand-600 to-indigo-700 rounded-2xl p-8 text-white shadow-xl relative overflow-hidden">
                    <div className="relative z-10">
                      <h2 className="text-3xl font-bold mb-2">{t.welcome}</h2>
                      <p className="text-brand-100 max-w-xl mb-8">{t.welcomeSubtitle}</p>
                      <button onClick={() => setActiveTab('generate')} className="bg-white text-brand-700 px-6 py-3 rounded-xl font-bold hover:shadow-lg transition-all flex items-center gap-2">
                        {nav.menu.generate} <ArrowRight size={18} />
                      </button>
                    </div>
                    <Bot size={200} className="absolute -right-10 -bottom-10 opacity-10 rotate-12" />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                    {[
                      { label: "Créditos", val: creditsLeft, icon: Coins, color: "text-amber-500" },
                      { label: "Histórico", val: history.length, icon: History, color: "text-blue-500" },
                      { label: "Saúde IA", val: "Optimal", icon: Activity, color: "text-emerald-500" },
                      { label: "Plano", val: subscription.planId, icon: Crown, color: "text-purple-500", cap: true }
                    ].map((stat, i) => (
                      <div key={i} className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
                        <stat.icon className={`mb-3 ${stat.color}`} size={24} />
                        <p className="text-xs text-slate-500 font-bold uppercase tracking-wider">{stat.label}</p>
                        <p className={`text-2xl font-black mt-1 ${stat.cap ? 'capitalize' : ''}`}>{stat.val}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeTab === 'inbox' && (
                <InboxPage lang={lang} establishmentId={selectedClientId} />
              )}

              {activeTab === 'generate' && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
                  <div className="space-y-6">
                    <AssistantTip status={isLoading ? 'loading' : currentReview ? 'success' : 'idle'} />
                    <ReviewForm onGenerate={handleGenerate} isLoading={isLoading} lang={lang} />
                  </div>
                  <div className="lg:sticky lg:top-8">
                    {currentReview ? (
                      <ResponseCard
                        review={currentReview}
                        lang={lang}
                        onAccept={handleAccept}
                        onDiscard={handleDiscard}
                        onRegenerate={handleRegenerate}
                        isWorking={isLoading || isActionWorking}
                      />
                    ) : (
                      <div className="h-96 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-2xl flex flex-col items-center justify-center text-slate-500">
                        <MessageSquareText size={48} className="mb-4 opacity-20" />
                        <p className="font-medium">{t.waitingInput}</p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {activeTab === 'analytics' && (
                <div className="space-y-5">
                  {/* RJ-16.4: separador «Visibilidade na IA» (maqueta aprovada a 30/11/2026). */}
                  <div role="tablist" aria-label={tr('Estatísticas', 'Statistics', 'Estadísticas')} className="flex gap-1 border-b border-slate-200 dark:border-slate-800">
                    {([['reviews', tr('Avaliações', 'Reviews', 'Reseñas')], ['ai', tr('Visibilidade na IA', 'AI visibility', 'Visibilidad en IA')]] as const).map(([key, label]) => (
                      <button key={key} type="button" role="tab" aria-selected={statsTab === key} onClick={() => setStatsTab(key)}
                        className={`px-3.5 py-2 text-sm -mb-px border-b-2 inline-flex items-center gap-2 ${statsTab === key ? 'border-brand-600 text-brand-700 font-semibold' : 'border-transparent text-slate-500 hover:text-slate-700'}`}>
                        {label}
                        {key === 'ai' && <span className="rounded-full border border-amber-300 bg-amber-50 px-1.5 text-[10px] font-bold uppercase text-amber-800">{tr('Novo', 'New', 'Nuevo')}</span>}
                      </button>
                    ))}
                  </div>
                  {statsTab === 'reviews' ? (
                    <Dashboard
                      history={history}
                      currentPlan={subscription.planId}
                      responsesRemaining={Math.max(0, creditLimit - subscription.creditsUsedThisPeriod)}
                      onGenerateFromReview={handleGenerateFromReview}
                    />
                  ) : (
                    <AIVisibilityPanel establishmentId={isAgencyPlan ? selectedClientId : null} onGoToPlans={canSeeBilling ? () => setActiveTab('pricing') : undefined} />
                  )}
                </div>
              )}
              {activeTab === 'team' && isAgencyPlan && canManageTeam && <AgencyTeamManagement />}
              {activeTab === 'platforms' && <PlatformList lang={lang} establishmentId={selectedClientId} planId={subscription.planId} />}
              {activeTab === 'business-profile' && <BusinessProfilePage />}
              {activeTab === 'agency' && isAgencyPlan && (
                <div className="space-y-6">
                  <AgencyClientsManager
                    clients={agencyClients}
                    selectedId={selectedClientId}
                    canManage={canManageTeam}
                    limit={PLANS.agency.maxEstablishments}
                    onSelect={setSelectedClientId}
                    onChanged={(selectId) => loadAgencyData(selectId)}
                  />
                  <AgencyOverviewPage clients={agencyOverview} />
                </div>
              )}
              {activeTab === 'pricing' && canSeeBilling && <BillingPage lang={lang} />}
              {activeTab === 'pricing' && !canSeeBilling && (
                <div className="mx-auto max-w-xl rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                  <h2 className="mb-2 text-lg font-semibold text-slate-900 dark:text-white">{tr('Planos e pagamentos', 'Plans and payments', 'Planes y pagos')}</h2>
                  <p>{tr('Está a trabalhar na conta de', 'You are working in the account of', 'Está trabajando en la cuenta de')} <strong>{teamMember?.agencyName || tr('uma agência', 'an agency', 'una agencia')}</strong>. {tr('O plano, os créditos e os pagamentos são geridos pelo dono da agência.', 'The plan, credits and payments are managed by the agency owner.', 'El plan, los créditos y los pagos los gestiona el propietario de la agencia.')}</p>
                </div>
              )}
              {activeTab === 'privacy' && <PrivacyDataPage />}
              {activeTab === 'complaints' && <ComplaintsPage establishmentId={selectedClientId} />}
              {activeTab === 'review-requests' && <ReviewRequestsPage establishmentId={selectedClientId} />}
              {activeTab === 'social' && <SocialPage key={`social-${selectedClientId ?? 'base'}`} establishmentId={isAgencyPlan ? selectedClientId : null} isAgency={isAgencyPlan} onGoToPlans={canSeeBilling ? () => setActiveTab('pricing') : undefined} />}
              {activeTab === 'extension' && <ExtensionPage />}
            </div>
          </Suspense>
        </main>
      </div>
      <UpgradeModal
        isOpen={showUpgradeModal}
        onClose={() => setShowUpgradeModal(false)}
        description={upgradeModalMessage}
        onUpgrade={() => {
          setShowUpgradeModal(false);
          setActiveTab('pricing');
        }}
      />
      {reportOpen && (
        <Suspense fallback={null}>
          <ReportIssueModal open={reportOpen} onClose={() => setReportOpen(false)} />
        </Suspense>
      )}
    </div>
    </LangProvider>
  );
}

export default MainApp;
