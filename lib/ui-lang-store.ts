// Língua escolhida na app, para quem está FORA do App: o ClerkProvider (index.tsx) fica por cima
// do App, porque o App usa os hooks do Clerk. O App avisa aqui sempre que a língua muda.
import { useSyncExternalStore } from 'react';
import type { Language } from '../utils/translations';
import { localeOf } from '../utils/i18n-core';

let current: Language = 'pt';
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
