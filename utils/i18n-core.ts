// Funções puras das línguas (sem React), para poderem ser testadas.
import type { Language } from './translations';

export function pick(lang: Language, pt: string, en: string, es: string): string {
  return lang === 'en' ? en : lang === 'es' ? es : pt;
}

/** Locale para datas e números. */
export const localeOf = (lang: Language) => (lang === 'en' ? 'en-GB' : lang === 'es' ? 'es-ES' : 'pt-PT');

/** Primeiro nome para o «Olá, …»: nome do Clerk, senão a parte do email antes do @. */
export function greetingName(firstName?: string | null, fullName?: string | null, email?: string | null): string {
  const first = String(firstName || '').trim() || String(fullName || '').trim().split(/\s+/)[0] || '';
  if (first) return first;
  const local = String(email || '').split('@')[0].replace(/[._+-]+/g, ' ').trim();
  return local ? local.charAt(0).toUpperCase() + local.slice(1) : '';
}

/**
 * Língua a partir das línguas do navegador (navigator.languages): pt, en ou es.
 * Usado nas páginas públicas abertas por clientes do negócio, que não escolhem língua.
 * Qualquer outra língua (francês, alemão…) fica em inglês, que entendem mais do que o português.
 */
export function langFromLocales(locales: readonly string[] | undefined | null): Language {
  for (const raw of locales || []) {
    const base = String(raw || '').toLowerCase().split(/[-_]/)[0];
    if (base === 'pt' || base === 'en' || base === 'es') return base;
  }
  return locales && locales.length ? 'en' : 'pt';
}

// Língua da interface para os pedidos à API (cabeçalho X-RJ-Lang). Atualizada pelo LangProvider.
let currentUiLang: Language = 'pt';
export const setUiLang = (lang: Language) => { currentUiLang = lang; };
export const uiLang = (): Language => currentUiLang;
