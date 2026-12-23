// Línguas da app (sem dependências nativas, para os testes em Node).
// A língua do telemóvel é aplicada por src/lib/i18n.ts, importado no arranque (src/app/_layout.tsx).
export type Lingua = 'pt' | 'en' | 'es';

let atual: Lingua = 'pt';

/** Primeira língua do telemóvel que conhecemos; outra qualquer (francês, alemão…) fica inglês; sem lista, português. */
export function linguaDe(locales: readonly (string | null | undefined)[] | null | undefined): Lingua {
  for (const raw of locales || []) {
    const base = String(raw || '').toLowerCase().split(/[-_]/)[0];
    if (base === 'pt' || base === 'en' || base === 'es') return base;
  }
  return locales && locales.length ? 'en' : 'pt';
}

export const definirLingua = (l: Lingua) => { atual = l; };
export const linguaAtual = (): Lingua => atual;

/** Escolhe o texto na língua da app. */
export const t = (pt: string, en: string, es: string): string => (atual === 'en' ? en : atual === 'es' ? es : pt);

/** Locale para datas. */
export const localeAtual = () => (atual === 'en' ? 'en-GB' : atual === 'es' ? 'es-ES' : 'pt-PT');

/** Primeiro nome para o «Olá, …»: nome do Clerk, senão a parte do email antes do @ (igual ao site). */
export function nomeSaudacao(firstName?: string | null, fullName?: string | null, email?: string | null): string {
  const first = String(firstName || '').trim() || String(fullName || '').trim().split(/\s+/)[0] || '';
  if (first) return first;
  const local = String(email || '').split('@')[0].replace(/[._+-]+/g, ' ').trim();
  return local ? local.charAt(0).toUpperCase() + local.slice(1) : '';
}

/** Iniciais para o círculo da conta: primeiro e último nome, ou a primeira letra do email. */
export function iniciais(fullName?: string | null, email?: string | null): string {
  const nomes = String(fullName || '').trim().split(/\s+/).filter(Boolean);
  const letras = nomes.length > 1 ? [nomes[0], nomes[nomes.length - 1]] : [nomes[0] || String(email || '')];
  return letras.map((n) => n.charAt(0).toUpperCase()).join('');
}
