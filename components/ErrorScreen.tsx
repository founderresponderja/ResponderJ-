import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { RJSymbol } from './Logo';
import { useT, pick } from '../utils/i18n';
import { getAppLang } from '../lib/ui-lang-store';
import { notifyError } from '../utils/notify';
import { reportReactError } from '../utils/clientErrors';
import { isStaleVersionError, reloadIfStale, reloadingNow } from '../utils/staleVersion';

// Ecrã de erro (maqueta aprovada a 28/12/2026). Antes, um erro ao desenhar deixava a página toda em branco.

const MAIN = 'min-h-11 bg-brand-600 hover:bg-brand-700 text-white font-semibold px-4 py-2 rounded-lg';
const SECOND = 'min-h-11 inline-flex items-center justify-center border-2 border-brand-600 text-brand-700 dark:text-brand-300 dark:border-brand-300 font-semibold px-4 py-2 rounded-lg';

function ErrorCard({ title, children, actions }: { title: React.ReactNode; children: React.ReactNode; actions: React.ReactNode }) {
  return (
    <div role="alert" className="w-full max-w-lg mx-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
      <div className="w-12 h-12 rounded-full bg-brand-50 dark:bg-slate-800 text-brand-700 dark:text-brand-300 flex items-center justify-center mb-4">
        <AlertTriangle size={26} aria-hidden="true" />
      </div>
      {title}
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{children}</p>
      <div className="mt-5 flex flex-col sm:flex-row gap-2 sm:gap-3">{actions}</div>
    </div>
  );
}

type BoundaryProps = {
  /** O que aparece em vez do que falhou. `retry` volta a desenhar; à segunda, ou se faltar um ficheiro, recarrega a página. */
  fallback: (retry: () => void) => React.ReactNode;
  /** Quando muda (outro negócio), volta a tentar sozinho. */
  resetKey?: unknown;
  children: React.ReactNode;
};

export class ErrorBoundary extends React.Component<BoundaryProps, { error: unknown; failed: boolean }> {
  // O projeto não instala os tipos do React: sem isto o TypeScript não conhece o que a classe herda.
  declare props: BoundaryProps;
  declare setState: (next: { error: unknown; failed: boolean }) => void;
  state = { error: null as unknown, failed: false };
  private retried = false;

  static getDerivedStateFromError(error: unknown) {
    return { error, failed: true };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo) {
    // Versão antiga aberta depois de uma atualização: a página recarrega sozinha, não é uma falha.
    if (reloadingNow() || reloadIfStale(error)) return;
    const e = error as Error | undefined;
    reportReactError(e?.message || String(error), `${e?.stack || ''}\n${info.componentStack || ''}`);
  }

  componentDidUpdate(before: BoundaryProps) {
    if (before.resetKey === this.props.resetKey) return;
    this.retried = false;
    if (this.state.failed) this.setState({ error: null, failed: false });
  }

  retry = () => {
    // Um ficheiro que não chegou fica marcado como falhado até recarregar.
    if (this.retried || isStaleVersionError(this.state.error)) { window.location.reload(); return; }
    this.retried = true;
    this.setState({ error: null, failed: false });
  };

  render() {
    if (!this.state.failed) return this.props.children;
    return reloadingNow() ? null : this.props.fallback(this.retry);
  }
}

/** A. Falhou uma página da área de cliente: o menu continua a funcionar. */
export function PageErrorCard({ onRetry, onReport }: { onRetry: () => void; onReport: () => void }) {
  const t = useT();
  return (
    <div className="py-8 md:py-16">
      <ErrorCard
        title={<h2 className="text-lg font-bold text-slate-900 dark:text-white">{t('Não foi possível mostrar esta página', 'This page could not be shown', 'No se pudo mostrar esta página')}</h2>}
        actions={<>
          <button type="button" onClick={onRetry} className={MAIN}>{t('Tentar novamente', 'Try again', 'Intentar de nuevo')}</button>
          <button type="button" onClick={onReport} className={SECOND}>{t('Reportar o erro', 'Report the problem', 'Informar del error')}</button>
        </>}
      >
        {t(
          'A falha é nossa e já ficou registada. O que estava guardado não se perdeu. O texto que ainda não tinha guardado pode ter-se perdido.',
          'This is our fault and it has been logged. Everything you had saved is safe. Text you had not saved yet may be lost.',
          'El fallo es nuestro y ya ha quedado registrado. Lo que estaba guardado no se ha perdido. El texto que aún no había guardado puede haberse perdido.',
        )}
      </ErrorCard>
    </div>
  );
}

/** Falhou a própria janela «Reportar um erro»: fecha-a e dá o email. */
export function ReportFailed({ onClose }: { onClose: () => void }) {
  const t = useT();
  React.useEffect(() => {
    notifyError(t('Não foi possível abrir. Escreva-nos para geral@responderja.pt.', 'Could not open. Write to us at geral@responderja.pt.', 'No se pudo abrir. Escríbanos a geral@responderja.pt.'));
    onClose();
  }, []);
  return null;
}

/** B. Falhou o site inteiro. Fica por cima de tudo, por isso não usa nada do App (nem a língua do contexto). */
export function SiteErrorScreen() {
  const t = (pt: string, en: string, es: string) => pick(getAppLang(), pt, en, es);
  return (
    <main className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-4 gap-6">
      <div className="flex items-center gap-2 text-xl font-bold text-slate-900 dark:text-white"><RJSymbol size={28} /><span>Responder Já</span></div>
      <ErrorCard
        title={<h1 className="text-lg font-bold text-slate-900 dark:text-white">{t('Algo correu mal', 'Something went wrong', 'Algo ha ido mal')}</h1>}
        actions={<>
          <button type="button" onClick={() => window.location.reload()} className={MAIN}>{t('Tentar novamente', 'Try again', 'Intentar de nuevo')}</button>
          <a href="/" className={SECOND}>{t('Página inicial', 'Home page', 'Página de inicio')}</a>
        </>}
      >
        {t('A falha é nossa e já ficou registada. Tente novamente. Se continuar, escreva-nos para', 'This is our fault and it has been logged. Please try again. If it keeps happening, write to us at', 'El fallo es nuestro y ya ha quedado registrado. Inténtelo de nuevo. Si continúa, escríbanos a')}{' '}
        <a href="mailto:geral@responderja.pt" className="font-semibold underline text-brand-700 dark:text-brand-300">geral@responderja.pt</a>.
      </ErrorCard>
    </main>
  );
}

export const SiteErrorBoundary = ({ children }: { children: React.ReactNode }) => (
  <ErrorBoundary fallback={() => <SiteErrorScreen />}>{children}</ErrorBoundary>
);
