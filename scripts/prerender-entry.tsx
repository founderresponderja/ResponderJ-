// As páginas públicas verdadeiras, em HTML, para scripts/prerender-static.mjs. A mesma estrutura do App.tsx, em português e
// em claro; quem escolheu outra língua ou o modo escuro vê a sua escolha assim que o site arranca.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import AboutPage from '../components/AboutPage';
import AccessibilityStatementPage from '../components/AccessibilityStatementPage';
import BlogPage, { BLOG_ARTICLES } from '../components/BlogPage';
import CookieManagementPage from '../components/CookieManagementPage';
import DeleteAccountInfoPage from '../components/DeleteAccountInfoPage';
import PrivacyPolicyPage from '../components/PrivacyPolicyPage';
import TermsAndConditionsPage from '../components/TermsAndConditionsPage';
import { PrefsProvider } from '../components/Preferencias';
import { PublicFooter } from '../components/PublicChrome';
import { LangProvider } from '../utils/i18n';
import { PLANS } from '../shared/plans';
import { pageMeta } from '../utils/page-meta';

export { BLOG_ARTICLES, PLANS, pageMeta };

const nada = () => {};
const PAGES: Record<string, { page: React.ReactElement; ownMain?: boolean }> = {
  '/blog': { page: <BlogPage path="/blog" onBack={nada} onNavigate={nada} /> },
  ...Object.fromEntries(BLOG_ARTICLES.map((a) => [`/blog/${a.slug}`, { page: <BlogPage path={`/blog/${a.slug}`} onBack={nada} onNavigate={nada} /> }])),
  '/about': { page: <AboutPage onBack={nada} onNavigate={nada} /> },
  '/privacy': { page: <PrivacyPolicyPage onBack={nada} /> },
  '/terms': { page: <TermsAndConditionsPage onBack={nada} /> },
  '/cookies': { page: <CookieManagementPage onBack={nada} /> },
  '/acessibilidade': { page: <AccessibilityStatementPage onBack={nada} />, ownMain: true },
  '/apagar-conta': { page: <DeleteAccountInfoPage onBack={nada} onLogin={nada} />, ownMain: true },
};
export const PATHS = Object.keys(PAGES);

export function render(path: string): string {
  const { page, ownMain } = PAGES[path];
  const Wrapper = ownMain ? 'div' : 'main';
  return renderToStaticMarkup(
    <LangProvider lang="pt">
      <PrefsProvider value={{ lang: 'pt', setLang: nada, theme: 'light', toggleTheme: nada }}>
        <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-white relative">
          <Wrapper id="conteudo">{page}</Wrapper>
          <PublicFooter onNavigate={nada} />
        </div>
      </PrefsProvider>
    </LangProvider>,
  ).replaceAll(' animate-fade-in', ''); // a página já está à vista: não volta a aparecer aos poucos
}
