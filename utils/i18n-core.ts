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
