// Tetos diários (ou mensais) guardados na base de dados: valem para todas as instâncias da Vercel.
import { createHash } from "node:crypto";
import { pool } from "../db.js";

export interface DailyLimit {
  key: string;
  max: number;
  /** Quanto gasta este pedido (por omissão, 1). */
  amount?: number;
  period?: "dia" | "mes" | "ciclo";
  /** Só no «ciclo»: dia em que começou (AAAA-MM-DD). */
  since?: string;
}

const PERIOD_START = {
  dia: "(now() AT TIME ZONE 'Europe/Lisbon')::date",
  mes: "date_trunc('month', now() AT TIME ZONE 'Europe/Lisbon')::date",
} as const;
/** Dia da linha: `param` leva o `since`, que só o «ciclo» tem. */
const startOf = (period: DailyLimit["period"], param: string) => period === "ciclo" ? `${param}::date` : `COALESCE(${param}::date, ${PERIOD_START[period!]})`;

export interface Spent { ok: boolean; key: string; used: number; period?: DailyLimit["period"] }

/**
 * Gasta em todos os limites ou em nenhum: pára no primeiro que já não tenha espaço e devolve o que gastou antes dele.
 * Contar e gravar é uma só instrução: dois pedidos ao mesmo tempo nunca passam os dois no último lugar.
 */
export async function spendDaily(limits: DailyLimit[]): Promise<Spent> {
  let last: Spent = { ok: true, key: "", used: 0 };
  for (const [i, { key, max, amount = 1, period = "dia", since = null }] of limits.entries()) {
    const { rows } = await pool.query(
      `INSERT INTO daily_usage AS u (day, key, used) SELECT ${startOf(period, "$4")}, $1, $2::int WHERE $2::int <= $3::int
       ON CONFLICT (day, key) DO UPDATE SET used = u.used + $2::int WHERE u.used + $2::int <= $3::int
       RETURNING used`, [`${period}:${key}`, amount, max, since]);
    if (!rows.length) {
      await giveBack(limits.slice(0, i));
      return { ok: false, key, used: max, period };
    }
    last = { ok: true, key, used: Number(rows[0].used), period };
  }
  return last;
}

/** Devolve o que o spendDaily gastou: o que se ia fazer não chegou a acontecer. */
export async function giveBack(limits: DailyLimit[]): Promise<void> {
  for (const { key, amount = 1, period = "dia", since = null } of limits) {
    await pool.query(`UPDATE daily_usage SET used = GREATEST(0, used - $2::int) WHERE day = ${startOf(period, "$3")} AND key = $1`, [`${period}:${key}`, amount, since]);
  }
}

/** Há espaço em todos? Só lê, para recusar cedo. */
export async function hasRoom(limits: DailyLimit[]): Promise<boolean> {
  for (const { key, max, amount = 1, period = "dia", since = null } of limits) {
    const { rows } = await pool.query(`SELECT used FROM daily_usage WHERE day = ${startOf(period, "$2")} AND key = $1`, [`${period}:${key}`, since]);
    if (Number(rows[0]?.used || 0) + amount > max) return false;
  }
  return true;
}

/**
 * Soma pedidos à contagem de uma janela curta (o minuto n.º `window`, por exemplo) e devolve o total de todos os servidores.
 * A limpeza da noite apaga estas linhas ao fim de um dia (services/retention.ts).
 */
export async function countInWindow(name: string, who: string, window: number, amount: number): Promise<number> {
  const { rows } = await pool.query(
    `INSERT INTO daily_usage AS u (day, key, used) VALUES (${PERIOD_START.dia}, $1, $2::int)
     ON CONFLICT (day, key) DO UPDATE SET used = u.used + $2::int RETURNING used`, [`janela:${name}:${window}:${who}`, amount]);
  return Number(rows[0]?.used || 0);
}

/** Endereço de email num limite: só uma impressão, nunca o endereço. */
export const limitKeyFor = (value: string) => createHash("sha256").update(value.trim().toLowerCase()).digest("hex").slice(0, 24);
