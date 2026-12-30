
import React, { useState, useEffect, Suspense, lazy, useMemo, useCallback, useRef } from 'react';
import { useClerk, useUser } from '@clerk/clerk-react';
import { ErrorBoundary, PageErrorCard, ReportFailed } from './ErrorScreen';
import { LangProvider, greetingName, pick } from '../utils/i18n';
import { PLANS } from '../shared/plans';
import { 
  LayoutDashboard,
  List,
  LogOut,
  CreditCard,
  Activity,
  Store,
  Bot,
  Coins,
  Crown,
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
  X,
} from 'lucide-react';
import { useDialogA11y } from '../hooks/useDialogA11y';
import { setasNoGrupo } from '../utils/teclado';

import InboxPage from './Inbox';
import { Logo } from './Logo';
import { BotaoTema } from './Preferencias';
import UpgradeModal from './UpgradeModal';
import { PLAN_CAPABILITIES, normalizePlan } from '../shared/planCapabilities';
import { translations, Language } from '../utils/translations';
import { Theme } from '../App';
import { useSubscription } from '../hooks/useSubscription';
import { clientForReview } from '../shared/inbox-focus';
import { readPortalReturn } from '../utils/portal-return';
import { abrirCalendarioPedido } from '../shared/social-schedule-link';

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
  onTrialResponseUsed?: () => Promise<void> | void;
}

// Internal Skeleton for Tabs
const TabSkeleton = () => (
  <div className="space-y-6 animate-fade-in w-full">
    <div className="h-8 w-64 skeleton rounded-lg"></div>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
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
  onTrialResponseUsed
}) => {
  const { signOut } = useClerk();
  const { user: clerkUser } = useUser();
  const accountEmail = clerkUser?.primaryEmailAddress?.emailAddress || '';
  const helloName = greetingName(clerkUser?.firstName, clerkUser?.fullName, accountEmail);
  const [statsTab, setStatsTab] = useState<'reviews' | 'ai'>('reviews');
  // Avaliação que Plataformas pede para abrir na Caixa de entrada.
  const [inboxReviewId, setInboxReviewId] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'inbox' | 'analytics' | 'platforms' | 'pricing' | 'business-profile' | 'crm' | 'social-manager' | 'team' | 'agency' | 'privacy' | 'complaints' | 'review-requests' | 'extension' | 'social'>(() => (abrirCalendarioPedido() ? 'social' // ?social=calendario: link do lembrete
    : new URLSearchParams(window.location.search).has('platformConnect') ? 'platforms' // regresso da autorização do Google ou do Facebook: o aviso e a escolha da página estão lá
    : 'overview'));
  // Sair da Caixa de entrada esquece a avaliação pedida por Plataformas.
  useEffect(() => {
    if (activeTab !== 'inbox') setInboxReviewId(null);
  }, [activeTab]);
  const [reportOpen, setReportOpen] = useState(false); // RJ-5.6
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

  // Plataformas → Caixa de entrada. Na agência, a avaliação abre no cliente a que pertence:
  // com outro cliente escolhido, a caixa filtrava por ele e aparecia vazia (revisão Graphify do #127).
  const openReviewInInbox = (reviewId: number, establishmentId: number | null) => {
    setSelectedClientId(clientForReview(selectedClientId, establishmentId, agencyClients.map((c) => c.id)));
    setInboxReviewId(reviewId);
    setActiveTab('inbox');
  };
  const [agencyOverview, setAgencyOverview] = useState<Array<{
    clientId: number;
    clientName: string;
    logoUrl?: string | null;
    pendingReviews: number;
    averageRating: number | null;
    responsesThisWeek: number;
    connectedPlatforms: string[];
  }>>([]);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  // Menu no telemóvel = janela (maqueta aprovada a 16/12/2026, RJ-A11Y.1): foco preso dentro, Escape fecha,
  // o foco volta a «Abrir o menu». No computador o menu está sempre à vista e não é janela.
  const fecharMenu = () => setIsMobileMenuOpen(false);
  const menuRef = useDialogA11y<HTMLDivElement>(fecharMenu, isMobileMenuOpen);
  // Rodar o tablet ou alargar a janela até ao computador (md, 768 px) com o menu aberto: fecha-o, senão
  // ficava janela (foco preso) sem fundo nem X à vista (revisão do PR #182).
  useEffect(() => {
    if (!isMobileMenuOpen || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(min-width: 768px)');
    if (mq.matches) { fecharMenu(); return; }
    const onChange = (e: MediaQueryListEvent) => { if (e.matches) fecharMenu(); };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [isMobileMenuOpen]);
  
  // Subscription state vem do hook useSubscription (Fase 4.3b parte 2).
  // Não há mais useState local nem localStorage — fonte única de verdade na BD.
  const subscription = useSubscription();

  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [upgradeModalMessage, setUpgradeModalMessage] = useState(() => pick(lang, 'Mude de plano para usar esta funcionalidade.', 'Change plan to use this feature.', 'Cambie de plan para usar esta función.'));

  const t = translations[lang].app;
  const nav = translations[lang].nav;
  const normalizedPlan = normalizePlan(subscription.planId);
  const planCapabilities = PLAN_CAPABILITIES[normalizedPlan];
  const isAgencyPlan = planCapabilities.hasClientManagement;
  const planKnown = !subscription.isInitialLoading && !subscription.error;
  // RJ-5.5: membro da equipa a trabalhar na conta da agência. Pagamentos são do dono;
  // a gestão da equipa é do dono e dos administradores. O servidor já bloqueava; o ecrã também.
  const teamMember = subscription.teamMember || null;

  // RJ-5.7: a Sofia pode abrir separadores (só os que este perfil vê).
  useEffect(() => {
    const allowed = new Set(['overview', 'inbox', 'analytics', 'platforms', 'business-profile', 'privacy', 'social']);
    const onNav = (e: any) => {
      const d = e?.detail || {};
      if (d.view !== 'app') return;
      // Igual ao botão do menu: sem estatísticas no plano, mostra os planos em vez de abrir um separador que o servidor recusa.
      // Só com o plano já conhecido: enquanto carrega (ou se falhar), quem paga não pode ouvir que não tem.
      if (d.tab === 'analytics' && planKnown && !planCapabilities.hasAnalytics) {
        setIsMobileMenuOpen(false);
        navState.current.openUpgradeModal(navState.current.lockedMessage);
        return;
      }
      const ok = allowed.has(d.tab)
        || (d.tab === 'pricing' && !teamMember)
        || ((d.tab === 'agency') && planCapabilities.hasClientManagement)
        || (d.tab === 'team' && planCapabilities.hasClientManagement && (!teamMember || teamMember.role === 'admin'));
      if (ok) { setActiveTab(d.tab); setIsMobileMenuOpen(false); } // fecha o menu do telemóvel, se estiver aberto
    };
    window.addEventListener('sofia:navigate', onNav);
    return () => window.removeEventListener('sofia:navigate', onNav);
  }, [teamMember, planCapabilities.hasClientManagement, planCapabilities.hasAnalytics, planKnown]);
  const canSeeBilling = !teamMember;
  const canManageTeam = !teamMember || teamMember.role === 'admin';

  // Regresso do portal do Stripe (/?portal=return): abre «Planos e Faturação» com um aviso.
  const [returnedFromPortal, setReturnedFromPortal] = useState(false);
  useEffect(() => {
    const { returned, cleanSearch } = readPortalReturn(window.location.search);
    if (!returned) return;
    window.history.replaceState({}, '', `${window.location.pathname}${cleanSearch}${window.location.hash}`);
    if (!canSeeBilling) return;
    setActiveTab('pricing');
    setReturnedFromPortal(true);
  }, [canSeeBilling]);
  // O aviso só vale para esta visita: deixa de aparecer quando se SAI de «Planos e Faturação».
  // (Só «activeTab !== 'pricing'» apagava-o logo no primeiro render, ainda no «Resumo».)
  const prevTabRef = useRef(activeTab);
  useEffect(() => {
    if (prevTabRef.current === 'pricing' && activeTab !== 'pricing') setReturnedFromPortal(false);
    prevTabRef.current = activeTab;
  }, [activeTab]);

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
  // O quadro e o PDF saem com os números de agora, não com os de quando a app abriu.
  useEffect(() => { if (activeTab === 'agency') loadAgencyData(); }, [activeTab, loadAgencyData]);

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
      
      {/* Fundo escurecido por trás do menu do telemóvel: tocar fecha. */}
      {isMobileMenuOpen && (
        <button
          type="button"
          aria-label={tr('Fechar o menu', 'Close the menu', 'Cerrar el menú')}
          className="md:hidden fixed inset-0 z-[45] bg-slate-900/50"
          onClick={fecharMenu}
        />
      )}

      {/* Sidebar optimized for repaint */}
      {/* Menu lateral: «complementary» (como o <aside> de antes) e, aberto no telemóvel, janela.
          A visibilidade só entra na transição ao fechar (desliza e depois fica invisível); ao abrir fica
          logo visível, senão o foco não entrava no menu (revisão do #182). */}
      <div
        id="menu-lateral"
        ref={menuRef}
        {...(isMobileMenuOpen ? { role: 'dialog', 'aria-modal': true, 'aria-label': tr('Menu', 'Menu', 'Menú') } : { role: 'complementary' })}
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border-r border-slate-200 dark:border-slate-800 flex flex-col transform duration-200 ease-in-out md:translate-x-0 ${isMobileMenuOpen ? 'translate-x-0 transition-transform' : '-translate-x-full max-md:invisible transition-[transform,visibility]'}`}>
        <div className="p-6 border-b border-slate-100 dark:border-slate-800">
          <div className="relative flex items-center gap-2 mb-1">
            <Logo className="w-8 h-8 text-brand-600" />
            <h1 className="text-xl font-bold tracking-tight">Responder Já</h1>
            {isMobileMenuOpen && (
              <button
                type="button"
                aria-label={tr('Fechar o menu', 'Close the menu', 'Cerrar el menú')}
                onClick={fecharMenu}
                className="md:hidden absolute -right-2 -top-1 p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X size={20} />
              </button>
            )}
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
                {subscription.planId === 'trial' ? (
                  // RJ-13.7 (maqueta aprovada a 21/12/2026): plano Gratuito — respostas do mês e data de renovação.
                  <>
                    <div className="text-xs text-slate-600 dark:text-slate-300 mb-1.5 px-1">
                      {tr(`Gratuito · ${subscription.creditsUsedThisPeriod} de ${creditLimit} respostas este mês`, `Free · ${subscription.creditsUsedThisPeriod} of ${creditLimit} replies this month`, `Gratis · ${subscription.creditsUsedThisPeriod} de ${creditLimit} respuestas este mes`)}
                    </div>
                    <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div className="h-full bg-brand-500 transition-all duration-500" style={{ width: `${usagePercentage}%` }}></div>
                    </div>
                    {subscription.renewsAt && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5 px-1">
                        {tr('Renova a', 'Renews on', 'Se renueva el')} {new Date(subscription.renewsAt).toLocaleDateString(lang === 'en' ? 'en-GB' : lang === 'es' ? 'es-ES' : 'pt-PT', { day: '2-digit', month: '2-digit' })}
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <div className="flex justify-between text-[10px] font-bold text-slate-500 uppercase mb-1.5 px-1">
                        <span>{nav.usage}</span>
                        <span>{subscription.creditsUsedThisPeriod}/{creditLimit}</span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div className="h-full bg-brand-500 transition-all duration-500" style={{ width: `${usagePercentage}%` }}></div>
                    </div>
                  </>
                )}
             </div>

             <div className="flex items-center gap-2">
                {/* No telemóvel o botão do modo escuro está sempre à vista, no cabeçalho. */}
                <div className="max-md:hidden"><BotaoTema theme={theme} toggleTheme={toggleTheme} /></div>
                <div role="group" aria-label={tr('Língua', 'Language', 'Idioma')} className="flex flex-1 gap-1 bg-slate-200/50 dark:bg-slate-800/50 p-1 rounded-lg">
                    {(['pt', 'en', 'es'] as Language[]).map((l) => (
                        <button key={l} aria-pressed={lang === l} onClick={() => setLang(l as Language)} className={`flex-1 min-h-9 max-md:min-h-11 text-sm font-semibold rounded ${lang === l ? 'bg-white dark:bg-slate-700 shadow-sm' : 'text-slate-600 dark:text-slate-300'}`}>
                            {l.toUpperCase()}
                        </button>
                    ))}
                </div>
             </div>
             <button onClick={handleLogout} className="mt-2 w-full min-h-11 flex items-center gap-3 px-4 rounded-lg text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 transition-colors">
                <LogOut size={18} aria-hidden /> {tr('Terminar sessão', 'Sign out', 'Cerrar sesión')}
             </button>
        </div>
      </div>

      {/* min-w-0: um conteúdo largo (calendário) desliza dentro da sua região em vez de alargar a coluna e ficar cortado. */}
      <div className="flex-1 min-w-0 md:ml-64 flex flex-col min-h-screen">
        <header className="md:hidden flex items-center justify-between p-3 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 sticky top-0 z-40">
            <button aria-label={tr('Abrir o menu', 'Open the menu', 'Abrir el menú')} onClick={() => setIsMobileMenuOpen(true)} className="flex h-11 w-11 items-center justify-center"><Menu size={20} /></button>
            {/* No telemóvel o menu fechado está invisível: este é o título (h1) da página. */}
            <div className="flex items-center gap-2"><Logo size={20} /><h1 className="font-bold">Responder Já</h1></div>
            <BotaoTema theme={theme} toggleTheme={toggleTheme} />
        </header>

        <main className="flex-1 p-4 md:p-8 max-w-7xl mx-auto w-full overflow-y-auto">
          {/* Plano Gratuito sem respostas este mês (RJ-13.7). */}
          {subscription.planId === 'trial' && subscription.status === 'active' && subscription.creditsRemaining <= 0 && (
            <div
              role="alert"
              className="sticky top-0 z-30 mb-6 -mx-4 md:-mx-8 px-4 md:px-8 py-3 bg-gradient-to-r from-brand-600 to-indigo-700 text-white shadow-md"
            >
              <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="text-xl shrink-0" aria-hidden="true">🎯</span>
                  <div className="text-sm leading-snug">
                    <strong className="font-semibold">
                      {tr(`Já usou as ${subscription.creditsTotal} respostas deste mês.`, `You have used this month's ${subscription.creditsTotal} replies.`, `Ha usado las ${subscription.creditsTotal} respuestas de este mes.`)}
                    </strong>
                    <span className="block opacity-90">
                      {subscription.renewsAt
                        ? tr(`Renovam a ${new Date(subscription.renewsAt).toLocaleDateString('pt-PT')}. Para mais respostas, mude de plano.`, `They renew on ${new Date(subscription.renewsAt).toLocaleDateString('en-GB')}. For more replies, change plan.`, `Se renuevan el ${new Date(subscription.renewsAt).toLocaleDateString('es-ES')}. Para más respuestas, cambie de plan.`)
                        : tr('Para mais respostas, mude de plano.', 'For more replies, change plan.', 'Para más respuestas, cambie de plan.')}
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
              {/* min-w-0: um nome comprido encolhe a caixa em vez de empurrar o rótulo para fora do ecrã no telemóvel */}
              <div className="flex min-w-0 items-center gap-2 text-sm">
                <label htmlFor="negocio-escolhido" className="text-slate-500 dark:text-slate-400">{tr('Negócio:', 'Business:', 'Negocio:')}</label>
                <select
                  id="negocio-escolhido"
                  value={selectedClientId || ''}
                  onChange={(e) => setSelectedClientId(e.target.value ? Number(e.target.value) : null)}
                  className="min-w-0 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  {agencyClients.map((client) => (
                    <option key={client.id} value={client.id}>{client.name}</option>
                  ))}
                </select>
                <button
                  onClick={() => setActiveTab('agency')}
                  className="shrink-0 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {canManageTeam ? tr('Gerir negócios', 'Manage businesses', 'Gestionar negocios') : tr('Ver negócios', 'View businesses', 'Ver negocios')}
                </button>
              </div>
            </div>
          )}
          <Suspense fallback={<TabSkeleton />}>
            <div key={activeTab} className="animate-fade-in">
            <ErrorBoundary resetKey={selectedClientId} fallback={(retry) => <PageErrorCard onRetry={retry} onReport={() => setReportOpen(true)} />}>

              {activeTab === 'overview' && (
                <div className="space-y-8">
                  <div className="bg-gradient-to-br from-brand-600 to-indigo-700 rounded-2xl p-8 text-white shadow-xl relative overflow-hidden">
                    <div className="relative z-10">
                      <h2 className="text-3xl font-bold mb-2">{t.welcome}</h2>
                      <p className="text-brand-100 max-w-xl mb-8">{t.welcomeSubtitle}</p>
                      <button onClick={() => setActiveTab('inbox')} className="bg-white text-brand-700 px-6 py-3 rounded-xl font-bold hover:shadow-lg transition-all flex items-center gap-2">
                        {tr('Abrir a Caixa de entrada', 'Open the Inbox', 'Abrir la Bandeja de entrada')} <ArrowRight size={18} aria-hidden />
                      </button>
                    </div>
                    <Bot size={200} className="absolute -right-10 -bottom-10 opacity-10 rotate-12" />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                    {[
                      { label: tr('Respostas disponíveis', 'Replies available', 'Respuestas disponibles'), val: subscription.creditsTotal === -1 ? tr('Ilimitadas', 'Unlimited', 'Ilimitadas') : creditsLeft, icon: Coins, color: "text-amber-700" },
                      { label: tr('Plano', 'Plan', 'Plan'), val: PLANS[normalizedPlan]?.label || subscription.planId, icon: Crown, color: "text-brand-600" },
                    ].map((stat, i) => (
                      <div key={i} className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
                        <stat.icon className={`mb-3 ${stat.color}`} size={24} aria-hidden />
                        <p className="text-xs text-slate-500 font-bold uppercase tracking-wider">{stat.label}</p>
                        <p className="text-2xl font-black mt-1">{stat.val}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeTab === 'inbox' && (
                <InboxPage lang={lang} establishmentId={selectedClientId} openReviewId={inboxReviewId} onOpenReviewHandled={() => setInboxReviewId(null)} />
              )}

              {activeTab === 'analytics' && (
                <div className="space-y-5">
                  {/* RJ-16.4: separador «Visibilidade na IA» (maqueta aprovada a 30/11/2026). */}
                  <div role="tablist" aria-label={tr('Estatísticas', 'Statistics', 'Estadísticas')} className="flex gap-1 border-b border-slate-200 dark:border-slate-800">
                    {([['reviews', tr('Avaliações', 'Reviews', 'Reseñas')], ['ai', tr('Visibilidade na IA', 'AI visibility', 'Visibilidad en IA')]] as const).map(([key, label]) => (
                      <button key={key} id={`estatisticas-${key}`} type="button" role="tab" aria-selected={statsTab === key} aria-controls="estatisticas-painel" tabIndex={statsTab === key ? 0 : -1} onKeyDown={setasNoGrupo} onClick={() => setStatsTab(key)}
                        className={`px-3.5 py-2 text-sm -mb-px border-b-2 inline-flex items-center gap-2 ${statsTab === key ? 'border-brand-600 text-brand-700 dark:text-brand-300 font-semibold' : 'border-transparent text-slate-500 hover:text-slate-700'}`}>
                        {label}
                        {key === 'ai' && <span className="rounded-full border border-amber-300 bg-amber-50 px-1.5 text-[10px] font-bold uppercase text-amber-800">{tr('Novo', 'New', 'Nuevo')}</span>}
                      </button>
                    ))}
                  </div>
                  <div role="tabpanel" id="estatisticas-painel" aria-labelledby={`estatisticas-${statsTab}`}>
                  {/* Suspense próprio: com o de cima, abrir um separador pela 1.ª vez escondia os separadores e o foco perdia-se. */}
                  <Suspense fallback={<TabSkeleton />}>
                  {statsTab === 'reviews' ? (
                    <Dashboard
                      currentPlan={subscription.planId}
                      responsesRemaining={Math.max(0, creditLimit - subscription.creditsUsedThisPeriod)}
                    />
                  ) : (
                    <AIVisibilityPanel establishmentId={isAgencyPlan ? selectedClientId : null} onGoToPlans={canSeeBilling ? () => setActiveTab('pricing') : undefined} />
                  )}
                  </Suspense>
                  </div>
                </div>
              )}
              {activeTab === 'team' && isAgencyPlan && canManageTeam && <AgencyTeamManagement />}
              {activeTab === 'platforms' && (
                <PlatformList
                  lang={lang}
                  establishmentId={selectedClientId}
                  planId={subscription.planId}
                  onOpenReview={openReviewInInbox}
                />
              )}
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
              {activeTab === 'pricing' && canSeeBilling && <BillingPage lang={lang} returnedFromPortal={returnedFromPortal} onDismissPortalNotice={() => setReturnedFromPortal(false)} />}
              {activeTab === 'pricing' && !canSeeBilling && (
                <div className="mx-auto max-w-xl rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                  <h2 className="mb-2 text-lg font-semibold text-slate-900 dark:text-white">{tr('Planos e pagamentos', 'Plans and payments', 'Planes y pagos')}</h2>
                  <p>{tr('Está a trabalhar na conta de', 'You are working in the account of', 'Está trabajando en la cuenta de')} <strong>{teamMember?.agencyName || tr('uma agência', 'an agency', 'una agencia')}</strong>. {tr('O plano, os créditos e os pagamentos são geridos pelo dono da agência.', 'The plan, credits and payments are managed by the agency owner.', 'El plan, los créditos y los pagos los gestiona el propietario de la agencia.')}</p>
                </div>
              )}
              {activeTab === 'privacy' && <PrivacyDataPage />}
              {activeTab === 'complaints' && <ComplaintsPage establishmentId={selectedClientId} onGoToPlans={canSeeBilling ? () => setActiveTab('pricing') : undefined} />}
              {activeTab === 'review-requests' && <ReviewRequestsPage establishmentId={selectedClientId} />}
              {activeTab === 'social' && <SocialPage key={`social-${selectedClientId ?? 'base'}`} establishmentId={isAgencyPlan ? selectedClientId : null} isAgency={isAgencyPlan} onGoToPlans={canSeeBilling ? () => setActiveTab('pricing') : undefined} />}
              {activeTab === 'extension' && <ExtensionPage />}
            </ErrorBoundary>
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
          setIsMobileMenuOpen(false); // «Ver planos» a partir do menu do telemóvel: mostra a página (revisão do #182)
        }}
      />
      {/* Se a janela falhar, fecha-se ela; o resto da área de cliente continua. */}
      {reportOpen && (
        <ErrorBoundary fallback={() => <ReportFailed onClose={() => setReportOpen(false)} />}>
          <Suspense fallback={null}>
            <ReportIssueModal open={reportOpen} onClose={() => setReportOpen(false)} />
          </Suspense>
        </ErrorBoundary>
      )}
    </div>
    </LangProvider>
  );
}

export default MainApp;
