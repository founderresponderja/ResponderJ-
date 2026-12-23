// Cores dos formulários da Clerk (entrar, criar conta, convite) no modo escuro. A Clerk desenha-os para fundo claro: sem
// isto, «Continuar com Google» e o nome dos campos ficavam pretos sobre quase preto (23/12/2026).
import type { Theme } from '../App';

export const CLERK_ESCURO = {
  colorBackground: '#1B1A1C', colorText: '#F4F1EC', colorTextSecondary: '#D5CEC2', colorNeutral: '#FFFFFF',
  colorInputBackground: '#2E2B28', colorInputText: '#F4F1EC', colorPrimary: '#73B7B8', colorTextOnPrimaryBackground: '#FFFFFF',
};
/** O botão principal é petróleo com letra branca nos dois modos (`colorPrimary` fica para as ligações). */
export const CLERK_BOTAO = 'bg-brand-600 hover:bg-brand-700';
/** `undefined` no modo claro: ficam as cores de sempre. */
export const clerkVariables = (theme: Theme) => (theme === 'dark' ? CLERK_ESCURO : undefined);
/** Para as janelas abertas por código (convite), que no modo claro usam o aspeto da Clerk. */
export const clerkJanela = (theme: Theme) => (theme === 'dark' ? { variables: CLERK_ESCURO, elements: { formButtonPrimary: CLERK_BOTAO } } : undefined);
