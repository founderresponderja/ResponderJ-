
import React, { useState, useEffect, useRef, Suspense, lazy } from 'react';
import { Toaster } from 'sonner';
import { AlertTriangle } from 'lucide-react';
import { useAuth, useClerk } from '@clerk/clerk-react';
import { setAppLang, linguaGuardada, lembrarLingua, temaGuardado, lembrarTema } from './lib/ui-lang-store';
import LandingPage from './components/LandingPage';
import SofiaChat from './components/SofiaChat';
import { Language } from './utils/translations';
import PricingPage from './components/PricingPage';
import { createCheckoutSession, redirectToCheckout } from './services/subscriptionService';
import { useSubscription } from './hooks/useSubscription';
import { PlanId } from './types';
import { getViewAs, stopViewAs } from './utils/viewAs';
import ConsentGate from './components/ConsentGate';
import { LangProvider, useT } from './utils/i18n';
import { Preferencias, PrefsProvider } from './components/Preferencias';
import { buildAuthHeaders } from './utils/api';
import { notifyError } from './utils/notify';
import { navegar } from './utils/navegar';
import DialogPanel from './components/ui/DialogPanel';
import BlogPage, { blogArticles } from './components/BlogPage';
import { ErrorBoundary } from './components/ErrorScreen';
import { PublicFooter } from './components/PublicChrome';
import { pageMeta } from './utils/page-meta';
import { lazyPage } from './utils/lazy-page';

// Lazy loading components for performance
const LoginPage = lazy(() => import('./components/LoginPage'));
const RegisterPage = lazy(() => import('./components/RegisterPage'));
const MainApp = lazy(() => import('./components/MainApp'));
const AboutPage = lazyPage(() => import('./components/AboutPage'));
const CookieManagementPage = lazyPage(() => import('./components/CookieManagementPage'));
const AccessibilityStatementPage = lazyPage(() => import('./components/AccessibilityStatementPage'));
const DeleteAccountInfoPage = lazyPage(() => import('./components/DeleteAccountInfoPage'));
const NoPlanPrivacyView = lazy(() => import('./components/NoPlanPrivacyView'));
const CONFIRMAR_PAGAMENTO_TENTATIVAS = 10;
const CONFIRMAR_PAGAMENTO_INTERVALO_MS = 2000;
const PrivacyPolicyPage = lazyPage(() => import('./components/PrivacyPolicyPage'));
const TermsAndConditionsPage = lazyPage(() => import('./components/TermsAndConditionsPage'));
const Backoffice = lazy(() => import('./components/Backoffice'));
const InvitePage = lazy(() => import('./components/InvitePage'));


type ViewState = 'landing' | 'login' | 'register' | 'app' | 'pricing' | 'about' | 'admin' | 'cookies' | 'invite' | 'privacy' | 'terms' | 'blog' | 'accessibility' | 'delete-account';
export type Theme = 'light' | 'dark';

/** Páginas públicas com o rodapé do site (a inicial tem o seu). */
const COM_RODAPE: ViewState[] = ['about', 'blog', 'privacy', 'terms', 'cookies', 'accessibility', 'delete-account'];
/** A página pública de um endereço (null = inicial, entrada, área de cliente…). */
function paginaPublica(endereco: string): ViewState | null {
  const caminho = endereco.replace(/(.)\/+$/, '$1'); // «/terms/» é «/terms»
  if (caminho === '/blog' || caminho.startsWith('/blog/')) return 'blog';
  const vistas: Record<string, ViewState> = {
    '/about': 'about', '/privacy': 'privacy', '/terms': 'terms', '/cookies': 'cookies', '/acessibilidade': 'accessibility', '/apagar-conta': 'delete-account',
  };
  return vistas[caminho] ?? null;
}
/** Antes de o React substituir o HTML da compilação (index.tsx): traz a página pedida, para não piscar. */
export async function carregarPagina(caminho: string): Promise<void> {
  const paginas: Partial<Record<ViewState, { load: () => Promise<void> }>> = {
    about: AboutPage, privacy: PrivacyPolicyPage, terms: TermsAndConditionsPage, cookies: CookieManagementPage,
    accessibility: AccessibilityStatementPage, 'delete-account': DeleteAccountInfoPage,
  };
  const vista = paginaPublica(caminho);
  if (vista) await paginas[vista]?.load();
}
/** Páginas do site com endereço próprio, abertas por uma ligação. */
const PAGINA_DO_SITE = /^\/(blog(\/[\w-]+)?|about|privacy|terms|cookies|acessibilidade|apagar-conta|login|register|pricing)?$/;

/** Desliza até um elemento quando ele aparecer (as páginas carregam em diferido), até 5 s. */
function scrollToWhenReady(id: string, tries = 50) {
  const el = document.getElementById(id);
  if (el) { el.scrollIntoView(); return; }
  if (tries > 0) window.setTimeout(() => scrollToWhenReady(id, tries - 1), 100);
}

// Loading fallback component
const PageLoader = () => {
  const t = useT();
  return (
  <div className="fixed inset-0 flex flex-col items-center justify-center bg-white dark:bg-slate-950 z-[9999]">
    <div className="w-12 h-12 border-4 border-brand-200 border-t-brand-600 rounded-full animate-spin mb-4"></div>
    <p className="text-slate-500 font-medium animate-pulse">{t('A carregar…', 'Loading…', 'Cargando…')}</p>
  </div>
  );
};

function App() {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const { signOut } = useClerk();
  const subscription = useSubscription();
  const [currentView, setCurrentView] = useState<ViewState>(() => paginaPublica(window.location.pathname) ?? 'landing');
  // Entre o blog e um artigo muda o endereço e não o ecrã.
  const [caminho, setCaminho] = useState(() => window.location.pathname);
  // Sem plano ativo: «Privacidade e dados» por cima do ecrã de planos (RJ-11.5, maqueta aprovada a 15/12/2026).
  const [semPlanoDados, setSemPlanoDados] = useState(false);
  const [aTentarPlano, setATentarPlano] = useState(false);
  const [returnView, setReturnView] = useState<ViewState>('landing');
  // Começa na língua guardada (só com consentimento «Funcionais»), senão em português.
  const [currentLang, setCurrentLang] = useState<Language>(() => linguaGuardada() ?? 'pt');
  // <html lang> e os ecrãs do Clerk seguem a língua escolhida (lib/ui-lang-store.ts).
  useEffect(() => { setAppLang(currentLang); lembrarLingua(currentLang); }, [currentLang]);
  const tr = (pt: string, en: string, es: string) => (currentLang === 'en' ? en : currentLang === 'es' ? es : pt);
  const [theme, setTheme] = useState<Theme>(() => temaGuardado() ?? 'light');
  const [inviteToken, setInviteToken] = useState<string | null>(null);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [isStartingCheckout, setIsStartingCheckout] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  useEffect(() => {
    const path = window.location.pathname;
    const canonicalUrl = `https://www.responderja.pt${path.replace(/(.)\/+$/, '$1')}`;
    const ogImage = 'https://www.responderja.pt/og-image-1200x630.png';
    const { title, description } = currentView === 'app'
      ? { title: 'Dashboard | Responder Já', description: 'Gestão de reviews, respostas IA e reputação online num só dashboard.' }
      : pageMeta(path, blogArticles);

    document.title = title;

    const setMeta = (selector: string, attr: 'name' | 'property', key: string, value: string) => {
      let el = document.head.querySelector(selector) as HTMLMetaElement | null;
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.setAttribute('content', value);
    };

    const setLink = (rel: string, href: string) => {
      let el = document.head.querySelector(`link[rel="${rel}"]`) as HTMLLinkElement | null;
      if (!el) {
        el = document.createElement('link');
        el.setAttribute('rel', rel);
        document.head.appendChild(el);
      }
      el.setAttribute('href', href);
    };

    setMeta('meta[name="description"]', 'name', 'description', description);
    setMeta('meta[property="og:title"]', 'property', 'og:title', title);
    setMeta('meta[property="og:description"]', 'property', 'og:description', description);
    setMeta('meta[property="og:url"]', 'property', 'og:url', canonicalUrl);
    setMeta('meta[property="og:image"]', 'property', 'og:image', ogImage);
    setMeta('meta[name="twitter:title"]', 'name', 'twitter:title', title);
    setMeta('meta[name="twitter:description"]', 'name', 'twitter:description', description);
    setMeta('meta[name="twitter:image"]', 'name', 'twitter:image', ogImage);
    setLink('canonical', canonicalUrl);
  }, [currentView, caminho]);

  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    lembrarTema(theme);
  }, [theme]);

  // A página de cada endereço, ao abrir o site e no «voltar» do navegador ou do telemóvel (antes mudava só o endereço).
  const agora = useRef({ comSessao: false, naApp: false });
  agora.current = { comSessao: !!isSignedIn, naApp: !!isSignedIn && (currentView === 'app' || currentView === 'admin') };
  useEffect(() => {
    const abrir = (e?: PopStateEvent) => {
      // O «voltar» não fecha a área de cliente nem o backoffice: perdia-se o que se estava a escrever.
      // (`isTrusted` é falso no aviso que o `navegar` envia: uma ligação carregada abre sempre.)
      if (e?.isTrusted && agora.current.naApp) return;
      // Depois do «voltar» do navegador, o botão «Voltar» da página leva ao início (o destino guardado já não é o certo).
      if (e?.isTrusted) setReturnView(agora.current.comSessao ? 'app' : 'landing');
      const path = window.location.pathname;
      setCaminho(path);
      // Página inicial e entrada: quem tem sessão vai para a área de cliente.
      const irPublica = (vista: ViewState) => setCurrentView(agora.current.comSessao ? 'app' : vista);
      if (path.startsWith('/convite/')) {
        const token = path.split('/convite/')[1];
        if (token) {
          setInviteToken(token);
          setCurrentView('invite');
        }
      } else if (path === '/agency' || path === '/reclamacoes') {
        setCurrentView('app');
      } else if (paginaPublica(path)) {
        setCurrentView(paginaPublica(path)!);
      } else if (path === '/pricing') {
        // Não há página de preços própria: abre a página inicial na secção «Preços».
        irPublica('landing');
        scrollToWhenReady('pricing');
      } else if (path === '/login') {
        irPublica('login');
      } else if (path === '/register') {
        irPublica('register');
      } else if (e && (path === '/app' || path === '/admin')) {
        setCurrentView(path === '/app' ? 'app' : 'admin');
      } else if (e) {
        irPublica('landing');
      }
    };
    abrir();
    window.addEventListener('popstate', abrir);
    return () => window.removeEventListener('popstate', abrir);
  }, []);

  // Depois de pagar: volta a pedir o plano de 2 em 2 s (até 10 vezes) enquanto não estiver ativo.
  const [confirmarPagamento, setConfirmarPagamento] = useState(0);
  const planoAtivo = subscription.status === 'active' || subscription.isTrialing;
  // Quem vem do Gratuito já está «ativo»: só o plano pago diz que o pagamento chegou.
  const pagamentoVisto = planoAtivo && subscription.planId !== 'trial';
  const refreshPlano = subscription.refresh;
  useEffect(() => {
    if (!confirmarPagamento) return;
    if (pagamentoVisto) { setConfirmarPagamento(0); return; }
    const t = setTimeout(() => { void refreshPlano(); setConfirmarPagamento((n) => n - 1); }, CONFIRMAR_PAGAMENTO_INTERVALO_MS);
    return () => clearTimeout(t);
  }, [confirmarPagamento, pagamentoVisto, refreshPlano]);

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const checkout = query.get('checkout');
    if (!checkout || !isSignedIn) return;

    const handleCheckoutResult = async () => {
      if (checkout === 'success') {
        await subscription.refresh();
        setCheckoutError(null);
        // O Stripe volta logo ao success_url, mas o webhook que ativa o plano pode chegar segundos depois:
        // sem voltar a perguntar, quem acabou de pagar via a janela «O seu plano terminou» (revisão do #187).
        setConfirmarPagamento(CONFIRMAR_PAGAMENTO_TENTATIVAS);
      } else if (checkout === 'cancelled') {
        setCheckoutError(tr('Pagamento cancelado. Pode tentar outra vez quando quiser.', 'Payment cancelled. You can try again whenever you like.', 'Pago cancelado. Puede volver a intentarlo cuando quiera.'));
      }
    };

    void handleCheckoutResult();

    query.delete('checkout');
    query.delete('session_id');
    const cleanQuery = query.toString();
    const cleanUrl = `${window.location.pathname}${cleanQuery ? `?${cleanQuery}` : ''}`;
    window.history.replaceState({}, '', cleanUrl);
  }, [isSignedIn, subscription]);

  useEffect(() => {
    if (!isLoaded) return;

    if (isSignedIn) {
      if (currentView === 'landing' || currentView === 'login' || currentView === 'register' || currentView === 'pricing') {
        setCurrentView('app');
      }
      return;
    }

    if (currentView === 'app' || currentView === 'admin') {
      setCurrentView('login');
    }
  }, [isLoaded, isSignedIn, currentView]);

  // Operadores e super administrador entram no backoffice, não na aplicação de cliente.
  // (A aplicação de cliente fica para o modo "ver como cliente", com contas-sandbox.)
  useEffect(() => {
    if (!isSignedIn || subscription.isInitialLoading) return;
    if (subscription.role !== 'customer' && currentView === 'app' && !getViewAs()) {
      window.history.replaceState({}, '', '/admin');
      setCurrentView('admin');
    }
  }, [isSignedIn, subscription.isInitialLoading, subscription.role, currentView]);

  const toggleTheme = () => {
    setTheme(prev => prev === 'light' ? 'dark' : 'light');
  };

  const handleNavigation = (view: ViewState) => {
    const protectedViews: ViewState[] = ['app', 'admin'];
    if (protectedViews.includes(view) && !isSignedIn) {
      setCurrentView('login');
      return;
    }

    setIsTransitioning(true);
    // Smooth navigation with minimal delay for performance
    requestAnimationFrame(() => {
      const routeMap: Record<ViewState, string> = {
        landing: '/',
        login: '/login',
        register: '/register',
        app: '/app',
        pricing: '/pricing',
        about: '/about',
        admin: '/admin',
        cookies: '/cookies',
        accessibility: '/acessibilidade',
        'delete-account': '/apagar-conta',
        invite: window.location.pathname,
        privacy: '/privacy',
        terms: '/terms',
        blog: '/blog',
      };
      const nextPath = routeMap[view];
      if (nextPath && nextPath !== window.location.pathname && view !== 'invite') {
        window.history.pushState({}, '', nextPath);
        setCaminho(nextPath); // senão, carregar a seguir no mesmo artigo não mudava nada
      }
      setCurrentView(view);
      setIsTransitioning(false);
      window.scrollTo({ top: 0, behavior: 'instant' });
    });
  };

  const handleSelectPlan = async (planId: PlanId) => {
    // RJ-13.7: com sessão iniciada e um plano pago por renovar, «Gratuito» abre o portal do Stripe para
    // cancelar a subscrição; o webhook passa a conta ao Gratuito. Antes terminava a sessão e ia para o registo.
    if (planId === 'trial' && isSignedIn) {
      try {
        setCheckoutError(null);
        setIsStartingCheckout(true);
        const res = await fetch('/api/billing/portal', { method: 'POST', headers: await buildAuthHeaders({ getToken }), body: '{}' });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.url) throw new Error(data?.error || data?.message || tr('Não foi possível abrir o Stripe.', 'Could not open Stripe.', 'No se pudo abrir Stripe.'));
        window.location.href = data.url;
      } catch (error: any) {
        setCheckoutError(error.message || tr('Não foi possível abrir o Stripe.', 'Could not open Stripe.', 'No se pudo abrir Stripe.'));
      } finally {
        setIsStartingCheckout(false);
      }
      return;
    }
    if (planId === 'trial') {
      try {
        if (isSignedIn) {
          await signOut();
        }
      } catch (error) {
        console.warn('Erro ao terminar sessão para trial:', error);
      }
      handleNavigation('register');
      return;
    }

    try {
      setCheckoutError(null);
      setIsStartingCheckout(true);
      if (!isSignedIn) {
        handleNavigation('login');
        return;
      }
      const session = await createCheckoutSession({ planId }, getToken);
      await redirectToCheckout(session.url);
    } catch (error: any) {
      setCheckoutError(error.message || tr('Não foi possível iniciar o pagamento.', 'Could not start the payment.', 'No se pudo iniciar el pago.'));
    } finally {
      setIsStartingCheckout(false);
    }
  };

  const handleTrialResponseUsed = async () => {
    // Após gerar resposta IA, o backend já decrementa créditos atomicamente
    // (Fase 4.2). Aqui apenas refrescamos o estado local para refletir o saldo novo.
    try {
      await subscription.refresh();
    } catch (error) {
      console.error('Erro ao refrescar subscrição:', error);
    }
  };

  const navigateToLeaf = (view: ViewState) => {
    setReturnView(currentView === 'login' || currentView === 'register' ? 'landing' : currentView);
    handleNavigation(view);
  };

  const sairSemPlano = async () => {
    // Só sai se o Clerk terminar mesmo a sessão; senão a pessoa julgava que tinha saído (revisão do #170).
    try {
      await signOut();
    } catch {
      notifyError(tr('Não foi possível terminar a sessão. Tente novamente.', 'Could not sign out. Please try again.', 'No se pudo cerrar la sesión. Inténtelo de nuevo.'));
      return;
    }
    setSemPlanoDados(false);
    handleNavigation('landing');
  };

  const handleLeafBack = () => {
    handleNavigation(returnView === currentView ? (isSignedIn ? 'app' : 'landing') : returnView);
  };

  // Ligações para páginas do próprio site: abrem sem o recarregar. Recarregar fazia voltar ao português e ao modo claro
  // quem não aceitou os cookies «Funcionais», que começam desligados (revisão do #219).
  useEffect(() => {
    const aoClicar = (e: MouseEvent) => {
      const ligacao = (e.target as Element).closest?.('a');
      const href = ligacao?.getAttribute('href') ?? '';
      if (!PAGINA_DO_SITE.test(href) || ligacao?.target || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      if (!(currentView === 'blog' && href.startsWith('/blog'))) setReturnView(currentView === 'login' || currentView === 'register' ? 'landing' : currentView);
      navegar(href);
    };
    document.addEventListener('click', aoClicar);
    return () => document.removeEventListener('click', aoClicar);
  });

  // Páginas que já têm o seu <main> (área de cliente, backoffice, declaração de acessibilidade);
  // nas restantes o conteúdo vai dentro de <main> (WCAG 1.3.1: regiões da página).
  const semPlano = currentView === 'app' && isSignedIn && !subscription.isInitialLoading && !(subscription.status === 'active' || subscription.isTrialing);
  const ownMain = currentView === 'accessibility' || currentView === 'delete-account'
    || (semPlano && semPlanoDados && !subscription.error)
    || (currentView === 'app' && isSignedIn && !subscription.isInitialLoading && (subscription.status === 'active' || subscription.isTrialing))
    || (currentView === 'admin' && isSignedIn && !subscription.isInitialLoading && subscription.role !== 'customer');
  const ViewWrapper = ownMain ? 'div' : 'main';

  return (
    <LangProvider lang={currentLang}>
    <PrefsProvider value={{ lang: currentLang, setLang: setCurrentLang, theme, toggleTheme }}>
    <div className={`min-h-screen ${theme === 'dark' ? 'bg-slate-950 text-white' : 'bg-slate-50 text-slate-900'} transition-colors duration-200 relative`}>
      <Suspense fallback={<PageLoader />}>
        <ViewWrapper id="conteudo" className={`transition-opacity duration-200 ${isTransitioning ? 'opacity-0' : 'opacity-100'}`}>
          {currentView === 'landing' && (
            <LandingPage 
              onNavigateToLogin={() => handleNavigation('login')} 
              onNavigateToAbout={() => navigateToLeaf('about')}
              onNavigateToTerms={() => navigateToLeaf('terms')}
              lang={currentLang} 
              setLang={setCurrentLang}
              theme={theme}
              toggleTheme={toggleTheme}
            />
          )}
          
          {currentView === 'login' && (
            <LoginPage 
              onLoginSuccess={() => handleNavigation('app')} 
              onBack={() => handleNavigation('landing')}
              onRegister={() => handleNavigation('register')}
              lang={currentLang}
              theme={theme}
            />
          )}

          {currentView === 'register' && (
            <RegisterPage 
              onRegisterSuccess={() => handleNavigation('app')} 
              onLoginClick={() => handleNavigation('login')}
              onBack={() => handleNavigation('login')}
              lang={currentLang}
              theme={theme}
            />
          )}

          {currentView === 'app' && isSignedIn && (
            subscription.isInitialLoading ? (
              <PageLoader />
            ) : (subscription.status === 'active' || subscription.isTrialing) ? (
              <MainApp 
                onLogout={() => handleNavigation('landing')}
                onNavigateToAdmin={() => handleNavigation('admin')}
                lang={currentLang}
                setLang={setCurrentLang}
                theme={theme}
                toggleTheme={toggleTheme}
                onNavigateToPrivacy={() => navigateToLeaf('privacy')}
                onNavigateToTerms={() => navigateToLeaf('terms')}
                onTrialResponseUsed={handleTrialResponseUsed}
              />
            ) : subscription.error ? (
              // Erro ao ler o plano: não se sabe se a pessoa tem plano, por isso não mostra os planos (maqueta aprovada a 15/12/2026).
              <div className="min-h-screen flex items-center justify-center p-6">
                <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
                  <Preferencias className="mb-2 -mr-3 justify-end" />
                  <h1 className="text-xl font-bold mb-2">{tr('Não foi possível carregar o seu plano', 'Could not load your plan', 'No se pudo cargar su plan')}</h1>
                  <p role="alert" className="text-slate-600 dark:text-slate-300 mb-4">{tr('Verifique a ligação à internet e tente novamente.', 'Check your internet connection and try again.', 'Compruebe la conexión a internet e inténtelo de nuevo.')}</p>
                  <button
                    type="button"
                    // aria-disabled e não disabled: um botão desativado perde o foco do teclado (vai para o body).
                    aria-disabled={aTentarPlano}
                    onClick={async () => { if (aTentarPlano) return; setATentarPlano(true); try { await subscription.refresh(); } finally { setATentarPlano(false); } }}
                    className="w-full min-h-11 rounded-lg bg-brand-600 hover:bg-brand-700 text-white font-semibold aria-disabled:opacity-60"
                  >
                    {aTentarPlano ? tr('A tentar…', 'Trying…', 'Intentando…') : tr('Tentar novamente', 'Try again', 'Intentar de nuevo')}
                  </button>
                  <button type="button" onClick={sairSemPlano} className="w-full min-h-11 mt-2 underline text-brand-700 dark:text-brand-300">{tr('Sair', 'Sign out', 'Salir')}</button>
                </div>
              </div>
            ) : semPlanoDados ? (
              <NoPlanPrivacyView onBack={() => setSemPlanoDados(false)} />
            ) : (
              <>
                {/* Sem plano, a pessoa continua a poder descarregar os dados, apagar a conta e sair.
                    (Com erro ao ler a subscrição aparece o ecrã de erro acima, sem planos nem faixa.) */}
                <div className="max-w-6xl mx-auto px-6 pt-6">
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 text-sm">
                    <p>{tr('Não tem um plano ativo. Pode descarregar os seus dados ou apagar a conta em Privacidade e dados.', 'You have no active plan. You can download your data or delete your account in Privacy and data.', 'No tiene un plan activo. Puede descargar sus datos o eliminar la cuenta en Privacidad y datos.')}</p>
                    <div className="flex flex-wrap items-center gap-x-4">
                      <button type="button" onClick={() => setSemPlanoDados(true)} className="min-h-11 underline text-brand-700 dark:text-brand-300">{tr('Privacidade e dados', 'Privacy and data', 'Privacidad y datos')}</button>
                      <button type="button" onClick={sairSemPlano} className="min-h-11 underline text-brand-700 dark:text-brand-300">{tr('Sair', 'Sign out', 'Salir')}</button>
                      <Preferencias className="ml-auto -mr-3" />
                    </div>
                  </div>
                </div>
                <PricingPage
                  isLoading={isStartingCheckout}
                  onSelectPlan={handleSelectPlan}
                  // Com a janela de fim de teste aberta, o aviso aparece dentro dela (por trás ninguém o via; revisão do #187).
                  error={subscription.status === 'expired' ? null : checkoutError}
                />
                {subscription.status === 'expired' && (
                  <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/60 p-4 overflow-y-auto">
                    {/* Foco preso na janela e devolvido ao fechar (DialogPanel). Sem onClose: Escape não fecha, porque a janela não tem «fechar». */}
                    <DialogPanel labelledBy="fim-teste-titulo" className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 p-6 shadow-2xl border border-slate-200 dark:border-slate-800">
                      <h3 id="fim-teste-titulo" className="text-xl font-bold mb-2">{tr('O seu plano terminou', 'Your plan has ended', 'Su plan ha terminado')}</h3>
                      <p className="text-slate-600 dark:text-slate-300 mb-5">
                        {tr('O período pago terminou sem renovação. Para continuar, mude para o plano Essencial.', 'The paid period ended without renewal. To continue, upgrade to the Essencial plan.', 'El periodo de pago terminó sin renovación. Para continuar, cambie al plan Essencial.')}
                      </p>
                      {checkoutError && (
                        <p role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/30 px-3 py-2.5 mb-5 text-sm text-red-800 dark:text-red-200">
                          <AlertTriangle size={16} className="mt-0.5 flex-shrink-0" aria-hidden="true" />
                          <span>{checkoutError}</span>
                        </p>
                      )}
                      <div className="flex flex-col sm:flex-row-reverse gap-2 sm:gap-3">
                        <button
                          onClick={() => handleSelectPlan('starter')}
                          className="min-h-11 bg-brand-600 hover:bg-brand-700 text-white font-semibold px-4 py-2 rounded-lg"
                        >
                          {tr('Mudar para Essencial', 'Upgrade to Essencial', 'Cambiar a Essencial')}
                        </button>
                        <button type="button" onClick={() => setSemPlanoDados(true)} className="min-h-11 border-2 border-brand-600 text-brand-700 dark:text-brand-300 dark:border-brand-300 font-semibold px-4 py-2 rounded-lg">
                          {tr('Privacidade e dados', 'Privacy and data', 'Privacidad y datos')}
                        </button>
                        <button type="button" onClick={sairSemPlano} className="min-h-11 underline text-brand-700 dark:text-brand-300 px-4 py-2">
                          {tr('Sair', 'Sign out', 'Salir')}
                        </button>
                      </div>
                    </DialogPanel>
                  </div>
                )}
              </>
            )
          )}

          {currentView === 'about' && <AboutPage onBack={handleLeafBack} onNavigate={(v) => (v === 'landing' || v === 'login' || v === 'register' ? handleNavigation(v) : navigateToLeaf(v))} />}
          {currentView === 'blog' && <BlogPage key={caminho} onBack={handleLeafBack} onNavigate={(v) => (v === 'landing' || v === 'login' || v === 'register' ? handleNavigation(v) : navigateToLeaf(v))} />}
          {currentView === 'cookies' && <CookieManagementPage onBack={handleLeafBack} />}
          {currentView === 'accessibility' && <AccessibilityStatementPage onBack={handleLeafBack} />}
          {currentView === 'delete-account' && <DeleteAccountInfoPage onBack={handleLeafBack} onLogin={() => handleNavigation(isSignedIn ? 'app' : 'login')} />}
          {currentView === 'privacy' && <PrivacyPolicyPage onBack={handleLeafBack} />}
          {currentView === 'terms' && <TermsAndConditionsPage onBack={handleLeafBack} />}
          {currentView === 'admin' && isSignedIn && (
            subscription.isInitialLoading ? <PageLoader /> :
            subscription.role !== 'customer' ? <Backoffice onLogout={async () => { await signOut(); handleNavigation('landing'); }} /> :
            <div className="min-h-screen flex items-center justify-center p-6 text-center"><p className="text-slate-600">{tr('Esta área é reservada a operadores da plataforma.', 'This area is reserved for platform operators.', 'Esta área está reservada a los operadores de la plataforma.')}</p></div>
          )}

          {currentView === 'invite' && inviteToken && (
            <InvitePage
              token={inviteToken}
              onNavigateToLogin={() => handleNavigation('login')}
              onSuccess={() => handleNavigation('app')}
              theme={theme}
            />
          )}
        </ViewWrapper>
        {/* Sem o rodapé, estas páginas não levavam a lado nenhum: nem as pessoas nem os motores de busca. */}
        {COM_RODAPE.includes(currentView) && <PublicFooter onNavigate={navigateToLeaf} />}
      </Suspense>

      {/* RJ-7.2: aceitação dos Termos e da Política de Privacidade na versão em vigor. */}
      {currentView === 'app' && isSignedIn && !getViewAs() && (
        <ConsentGate onOpenDocument={(doc) => navigateToLeaf(doc)} />
      )}
      <aside aria-label={tr('Ajuda da Sofia', 'Sofia help', 'Ayuda de Sofía')}>{/* Se a Sofia falhar, desaparece ela e fica o resto. */}<ErrorBoundary fallback={() => null}><SofiaChat lang={currentLang} /></ErrorBoundary></aside>
      {!getViewAs() && subscription.teamMember && (
        <div className="fixed inset-x-0 bottom-0 z-[10000] flex items-center justify-center gap-2 bg-brand-900 px-4 py-1.5 text-xs font-medium text-white shadow">
          <span>{tr('Equipa de', 'Team of', 'Equipo de')} <strong>{subscription.teamMember.agencyName || tr('agência', 'agency', 'agencia')}</strong>: {tr('está a trabalhar na conta da agência com os créditos do plano dela. Pagamentos ficam com o dono da agência.', 'you are working in the agency account with its plan credits. Payments stay with the agency owner.', 'está trabajando en la cuenta de la agencia con los créditos de su plan. Los pagos quedan a cargo del dueño de la agencia.')}</span>
        </div>
      )}
      {getViewAs() && (
        <div className="fixed inset-x-0 top-0 z-[10001] flex items-center justify-center gap-3 bg-amber-400 px-4 py-2 text-sm font-medium text-amber-950 shadow">
          <span>Modo de teste: a ver como <strong>{getViewAs()!.label}</strong>. Dados simulados; pagamentos, publicações e ligações reais estão desligados.</span>
          <button onClick={stopViewAs} className="rounded-md bg-amber-950 px-3 py-1 text-xs font-semibold text-amber-50 hover:bg-amber-900">Voltar ao backoffice</button>
        </div>
      )}
      <Toaster position="top-right" richColors closeButton />
    </div>
    </PrefsProvider>
    </LangProvider>
  );
}

export default App;
