// Escolhas de aspeto e língua (maqueta 7A). Sem React Native, para se testar fora do telemóvel.
import type { Lingua } from './i18n-core';

export type Aspeto = 'telemovel' | 'claro' | 'escuro';
export type EscolhaDeLingua = 'telemovel' | Lingua;

export const lerAspeto = (guardado: string | null | undefined): Aspeto => (guardado === 'claro' || guardado === 'escuro' ? guardado : 'telemovel');
export const lerLingua = (guardado: string | null | undefined): EscolhaDeLingua => (guardado === 'pt' || guardado === 'en' || guardado === 'es' ? guardado : 'telemovel');
export const ficaEscuro = (aspeto: Aspeto, telemovelEscuro: boolean) => aspeto === 'escuro' || (aspeto === 'telemovel' && telemovelEscuro);

/** Cada língua escrita na própria língua. */
export const NOME_LINGUA: Record<Lingua, string> = { pt: 'Português', en: 'English', es: 'Español' };
