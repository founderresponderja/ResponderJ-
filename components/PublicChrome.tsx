import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { Logo } from './Logo';
import { useT } from '../utils/i18n';
import { Preferencias } from './Preferencias';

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
          <a href="/apagar-conta" className={link}>{t('Apagar a conta', 'Delete your account', 'Eliminar la cuenta')}</a>
          <a href="https://www.livroreclamacoes.pt/" target="_blank" rel="noopener noreferrer" className={link}>{t('Livro de Reclamações', 'Complaints Book', 'Libro de Reclamaciones')}</a>
        </nav>
      </div>
    </footer>
  );
}

/** Fundo comum às páginas do rodapé (Termos, Privacidade, Cookies, Acessibilidade, Sobre, Blog). */
export const FOOTER_PAGE_BG = 'min-h-screen bg-gradient-to-br from-brand-50 via-white to-slate-50 dark:from-slate-950 dark:via-slate-950 dark:to-slate-950 text-slate-900 dark:text-slate-100 font-sans animate-fade-in';

/** Cabeçalho comum às páginas do rodapé: «Voltar», ícone, título e subtítulo, na cor da marca. */
export function PageHero({ onBack, icon: Icon, title, titleLang, subtitle, width = 'max-w-4xl', backLabel }: {
  onBack: () => void; icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>; title: string; subtitle?: string; width?: string;
  /** Língua do título, quando não é a da página (documentos e artigos só em português). */
  titleLang?: string;
  /** Texto do botão de voltar (por omissão «Voltar»). */
  backLabel?: string;
}) {
  const t = useT();
  return (
    <header className="bg-gradient-to-r from-brand-600 to-brand-700 text-white shadow-lg border-b border-brand-800 sticky top-0 z-50">
      <div className={`${width} mx-auto px-4 py-6 max-md:py-3`}>
        <div className="flex items-center gap-x-4 max-md:flex-wrap">
          <button type="button" onClick={onBack} className="flex items-center gap-2 px-3 py-1.5 max-md:-ml-3 rounded-lg hover:bg-brand-800 transition-colors text-sm font-medium text-white/90 hover:text-white shrink-0">
            <ArrowLeft className="w-4 h-4" aria-hidden /> {backLabel ?? t('Voltar', 'Back', 'Volver')}
          </button>
          <div className="min-w-0 flex-1 max-md:order-last max-md:basis-full">
            <h1 className="text-2xl font-bold flex items-center gap-2" lang={titleLang}><Icon className="w-6 h-6 shrink-0" aria-hidden /> {title}</h1>
            {subtitle && <p className="text-brand-100 text-sm mt-1">{subtitle}</p>}
          </div>
          <Preferencias sobreCor className="ml-auto" />
        </div>
      </div>
    </header>
  );
}
