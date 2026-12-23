// Língua e modo claro/escuro: os mesmos controlos em todas as páginas, também no telemóvel. Até 23/12/2026, na página
// inicial estavam escondidos abaixo dos 768 px e nas outras páginas públicas não existiam.
import React, { createContext, useContext } from 'react';
import { Moon, Sun } from 'lucide-react';
import type { Theme } from '../App';
import type { Language } from '../utils/translations';
import { useT } from '../utils/i18n';

type Prefs = { lang: Language; setLang: (l: Language) => void; theme: Theme; toggleTheme: () => void };
const PrefsContext = createContext<Prefs | null>(null);
export const PrefsProvider = PrefsContext.Provider;
export const usePrefs = () => useContext(PrefsContext);

/** Cada língua escrita na própria língua: quem não lê português tem de encontrar a sua. */
const LINGUAS: [Language, string][] = [['pt', 'Português'], ['en', 'English'], ['es', 'Español']];

export function BotaoTema({ theme, toggleTheme, className = 'text-slate-600 dark:text-slate-300 md:hover:bg-slate-200/60 md:dark:hover:bg-slate-800' }: Pick<Prefs, 'theme' | 'toggleTheme'> & { className?: string }) {
  const t = useT();
  return (
    <button type="button" onClick={toggleTheme} className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg transition-colors ${className}`}
      aria-label={theme === 'light' ? t('Mudar para o modo escuro', 'Switch to dark mode', 'Cambiar al modo oscuro') : t('Mudar para o modo claro', 'Switch to light mode', 'Cambiar al modo claro')}>
      {theme === 'light' ? <Moon size={20} aria-hidden /> : <Sun size={20} aria-hidden />}
    </button>
  );
}

/** `sobreCor`: em cima do cabeçalho petróleo das páginas do rodapé. */
export function Preferencias({ sobreCor = false, className = '' }: { sobreCor?: boolean; className?: string }) {
  const prefs = usePrefs();
  const t = useT();
  if (!prefs) return null;
  return (
    <div className={`flex items-center ${className}`}>
      <select aria-label={t('Língua', 'Language', 'Idioma')} value={prefs.lang} onChange={(e) => prefs.setLang(e.target.value as Language)}
        className={`h-11 cursor-pointer rounded-lg px-1 text-base md:text-sm font-medium transition-colors ${sobreCor ? 'bg-brand-700 text-white' : 'bg-transparent text-slate-600 dark:text-slate-300 md:hover:bg-slate-200/60 md:dark:hover:bg-slate-800'}`}>
        {LINGUAS.map(([valor, nome]) => <option key={valor} value={valor} lang={valor} className="bg-white text-slate-900 dark:bg-slate-900 dark:text-white">{nome}</option>)}
      </select>
      <BotaoTema theme={prefs.theme} toggleTheme={prefs.toggleTheme} className={sobreCor ? 'text-white md:hover:bg-brand-800' : undefined} />
    </div>
  );
}
