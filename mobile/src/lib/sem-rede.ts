// Avaliações guardadas no telemóvel para abrir sem rede (RJ-11.3; maqueta aprovada a 21/12/2026).
// Só a lógica, sem dependências do telemóvel, para os testes correrem no Node (tests/app-sem-rede.test.ts).
// A escrita no disco está em lib/sem-rede-disco.ts.
import type { Filtro, InboxItem } from './inbox';

/** Quantas avaliações se guardam por filtro (a 1.ª página e as seguintes já vistas, até este limite). */
export const MAX_GUARDADAS = 100;
const VERSAO = 1;

export type Guardado = { v: number; conta: string; filtro: Filtro; guardadoEm: string; itens: InboxItem[]; total: number };

export const nomeFicheiro = (filtro: Filtro) => `caixa-${filtro || 'todas'}.json`;

/** Texto a escrever no disco. A conta vai lá dentro: só a mesma conta o pode ler. */
export function paraGuardar(conta: string, filtro: Filtro, itens: InboxItem[], total: number, agora = new Date()): string {
  const g: Guardado = { v: VERSAO, conta, filtro, guardadoEm: agora.toISOString(), itens: itens.slice(0, MAX_GUARDADAS), total };
  return JSON.stringify(g);
}

/**
 * Lê o que foi guardado. Devolve null se não houver, se estiver estragado, se for de outra versão
 * ou de **outra conta** (ex.: a sessão expirou com a app fechada e entrou outra pessoa).
 */
export function lerGuardado(texto: string | null | undefined, conta: string | null | undefined, filtro: Filtro): Guardado | null {
  if (!texto || !conta) return null;
  try {
    const g = JSON.parse(texto) as Guardado;
    if (!g || g.v !== VERSAO || g.conta !== conta || g.filtro !== filtro || !Array.isArray(g.itens)) return null;
    if (Number.isNaN(Date.parse(g.guardadoEm))) return null;
    return g;
  } catch {
    return null;
  }
}

/**
 * O pedido falhou por falta de rede? Um erro com `status` veio do servidor (ApiError): aí há rede
 * e mostra-se a mensagem do servidor. Qualquer outro erro (fetch sem ligação, token do Clerk sem
 * rede) conta como «sem rede».
 */
export function eSemRede(e: unknown): boolean {
  return !(e && typeof (e as { status?: unknown }).status === 'number');
}

/** Hora em que a lista foi guardada, como aparece na faixa («14:32»). */
export const horaGuardada = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

// Estado partilhado entre a Caixa de entrada e o ecrã da avaliação: a Caixa sabe que está sem rede
// e a avaliação aberta a partir dela mostra a faixa e desliga os botões que precisam do servidor.
let semRede = false;
export const estaSemRede = () => semRede;
export const marcarSemRede = (valor: boolean) => { semRede = valor; };

// Apagar o que está no disco ao sair da conta (lib/conta.ts). O disco (expo-file-system) fica em
// lib/sem-rede-disco.ts, que se regista aqui ao arrancar (app/_layout.tsx): assim a lib/conta.ts
// não depende de módulos nativos e os testes continuam a correr no Node.
let apagarDisco: () => void = () => {};
export const registarApagarDisco = (f: () => void) => { apagarDisco = f; };
export const apagarGuardado = () => { semRede = false; apagarDisco(); };
