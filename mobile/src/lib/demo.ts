// Contas de demonstração («Ver como cliente»), só para administração (maquetas 6B e 6C, aprovadas a 23/12/2026).
// O servidor só aceita X-View-As de operadores e só para contas de demonstração (server/auth.ts).
// Fica só na memória: fechar a app ou sair da conta termina a demonstração.
import { redesenharEcras } from './ecras';

export type Demo = { userId: number; label: string };
let atual: Demo | null = null;

export const demoAtual = () => atual;
export function definirDemo(d: Demo | null): void {
  if (atual === d) return;
  atual = d;
  redesenharEcras();
}

/** O backoffice e as notificações são sempre da própria conta de administração. */
export function cabecalhoDemo(caminho: string): Record<string, string> {
  return atual && !/^\/?(backoffice|push)(\/|$)/.test(caminho) ? { 'X-View-As': String(atual.userId) } : {};
}

/** Dono das avaliações guardadas no telemóvel: as da demonstração nunca se misturam com as da conta. */
export const donoDosDados = (userId: string | null | undefined) => (userId && atual ? `${userId}:demo-${atual.userId}` : userId ?? undefined);
