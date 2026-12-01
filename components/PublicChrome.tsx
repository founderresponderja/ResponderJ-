import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { Logo } from './Logo';
import { useT } from '../utils/i18n';

// Cabeçalho e rodapé comuns às páginas públicas (Sobre, Blog). Antes cada página tinha o seu,
// com cores e ligações diferentes da página inicial.

export type PublicTarget = 'landing' | 'login' | 'register' | 'about' | 'privacy' | 'terms' | 'cookies';

/** Abre os Termos já na secção «Identificação do prestador» (DL 7/2004). */
export function goToLegalId(onNavigate: (v: PublicTarget) => void, tries = 50) {
  onNavigate('terms');
  const go = (n: number) => {
    const el = document.getElementById('identificacao');
    if (el) { el.scrollIntoView(); return; }
    if (n > 0) window.setTimeout(() => go(n - 1), 100);
  };
  window.setTimeout(() => go(tries), 50);
}

export function PublicHeader({ onNavigate, backLabel }: { onNavigate: (v: PublicTarget) => void; backLabel?: string }) {
  const t = useT();
  return (
    <header className="sticky top-0 z-50 w-full bg-white/80 dark:bg-slate-950/80 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap justify-between items-center gap-3">
        <button type="button" onClick={() => onNavigate('landing')} className="flex items-center gap-2" aria-label={t('Responder Já — página inicial', 'Responder Já — home page', 'Responder Já — página de inicio')}>
          <Logo className="w-8 h-8" />
          <span className="text-xl font-bold text-brand-600 dark:text-white">Responder Já</span>
        </button>
        <div className="flex items-center gap-4">
          {backLabel && (
            <button type="button" onClick={() => onNavigate('landing')} className="hidden sm:flex items-center gap-1 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-brand-600">
              <ArrowLeft size={16} aria-hidden /> {backLabel}
            </button>
          )}
          <button type="button" onClick={() => onNavigate('login')} className="text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-brand-600">
            {t('Entrar na Conta', 'Sign in', 'Iniciar sesión')}
          </button>
          <button type="button" onClick={() => onNavigate('register')} className="rounded-full bg-brand-600 hover:bg-brand-700 px-5 py-2.5 text-sm font-bold text-white shadow-sm">
            {t('Testar Grátis', 'Try for free', 'Probar gratis')}
          </button>
        </div>
      </div>
    </header>
  );
}

export function PublicFooter({ onNavigate }: { onNavigate: (v: PublicTarget) => void }) {
  const t = useT();
  const link = 'hover:text-white transition-colors';
  return (
    <footer className="bg-slate-950 text-slate-400 py-12 border-t border-slate-900">
      <div className="max-w-7xl mx-auto px-4 flex flex-col md:flex-row justify-between items-center gap-6">
        <div className="flex items-center gap-2">
          <Logo className="w-6 h-6 text-slate-500" />
          <span className="text-lg font-bold text-slate-200">Responder Já</span>
        </div>
        <div className="text-sm">© {new Date().getFullYear()} Responder Já · Amplia Solutions</div>
        <nav aria-label={t('Rodapé', 'Footer', 'Pie de página')} className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm">
          <a href="/blog" className={link}>Blog</a>
          <button type="button" onClick={() => onNavigate('about')} className={link}>{t('Sobre nós', 'About us', 'Sobre nosotros')}</button>
          <button type="button" onClick={() => onNavigate('privacy')} className={link}>{t('Privacidade', 'Privacy', 'Privacidad')}</button>
          <button type="button" onClick={() => onNavigate('terms')} className={link}>{t('Termos', 'Terms', 'Términos')}</button>
          <button type="button" onClick={() => onNavigate('cookies')} className={link}>{t('Cookies', 'Cookies', 'Cookies')}</button>
          <button type="button" onClick={() => goToLegalId(onNavigate)} className={link}>{t('Identificação legal', 'Legal information', 'Información legal')}</button>
          <a href="/acessibilidade" className={link}>{t('Acessibilidade', 'Accessibility', 'Accesibilidad')}</a>
          <a href="https://www.livroreclamacoes.pt/" target="_blank" rel="noopener noreferrer" className={link}>{t('Livro de Reclamações', 'Complaints Book', 'Libro de Reclamaciones')}</a>
        </nav>
      </div>
    </footer>
  );
}
