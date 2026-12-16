// Língua escolhida na app, para quem está FORA do App: o ClerkProvider (index.tsx) fica por cima
// do App, porque o App usa os hooks do Clerk. O App avisa aqui sempre que a língua muda.
import { useSyncExternalStore } from 'react';
import type { Language } from '../utils/translations';
import { localeOf } from '../utils/i18n-core';

// Lembrar a língua escolhida ao recarregar a página (decisão do Luís a 16/12/2026).
// A Política de Cookies põe a «Preferência de idioma» nos cookies funcionais: só fica guardada com o
// consentimento «Funcionais» (cookie-consent, CookieManagementPage). Sem ele, apaga-se e volta a «pt».
const CHAVE_LINGUA = 'rj-lang';
const LINGUAS: readonly Language[] = ['pt', 'en', 'es'];

function consentimentoFuncional(): boolean {
  try {
    return JSON.parse(localStorage.getItem('cookie-consent') || '{}')?.functional === true;
  } catch {
    return false;
  }
}

export function linguaGuardada(): Language | null {
  try {
    if (!consentimentoFuncional()) return null;
    const v = localStorage.getItem(CHAVE_LINGUA);
    return LINGUAS.includes(v as Language) ? (v as Language) : null;
  } catch {
    return null;
  }
}

export function lembrarLingua(lang: Language): void {
  try {
    if (consentimentoFuncional()) localStorage.setItem(CHAVE_LINGUA, lang);
    else localStorage.removeItem(CHAVE_LINGUA);
  } catch {
    /* sem armazenamento */
  }
}

// Começa já na língua guardada (senão pt), antes da primeira pintura: o Clerk e o <html lang> não
// aparecem em português por um instante a quem tinha escolhido outra língua (revisão do #184).
let current: Language = linguaGuardada() ?? 'pt';
if (typeof document !== 'undefined') document.documentElement.lang = localeOf(current);
const listeners = new Set<() => void>();

export function getAppLang(): Language {
  return current;
}

export function setAppLang(lang: Language): void {
  // O atributo lang da página diz ao leitor de ecrã com que voz ler (WCAG 3.1.1).
  // Antes ficava sempre «pt-PT», mesmo com a app em inglês ou espanhol.
  if (typeof document !== 'undefined') document.documentElement.lang = localeOf(lang);
  if (lang === current) return;
  current = lang;
  listeners.forEach((l) => l());
}

export function subscribeAppLang(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useAppLang = (): Language => useSyncExternalStore(subscribeAppLang, getAppLang, getAppLang);

