// Tetos diários (ou mensais) guardados na base de dados: valem para todas as instâncias da Vercel.
import { createHash } from "node:crypto";
import { pool } from "../db.js";

export interface DailyLimit {
  key: string;
  max: number;
  /** Quanto gasta este pedido (por omissão, 1). */
  amount?: number;
  period?: "dia" | "mes";
}

const PERIOD_START = {
  dia: "(now() AT TIME ZONE 'Europe/Lisbon')::date",
  mes: "date_trunc('month', now() AT TIME ZONE 'Europe/Lisbon')::date",
} as const;

/**
 * Gasta em cada limite, por ordem, e pára no primeiro que já não tenha espaço. Contar e gravar é uma só instrução:
 * dois pedidos ao mesmo tempo nunca passam os dois no último lugar.
 */
export async function spendDaily(limits: DailyLimit[]): Promise<{ ok: boolean; key: string; used: number }> {
  let last = { ok: true, key: "", used: 0 };
  for (const { key, max, amount = 1, period = "dia" } of limits) {
    const { rows } = await pool.query(
      `INSERT INTO daily_usage AS u (day, key, used) SELECT ${PERIOD_START[period]}, $1, $2::int WHERE $2::int <= $3::int
       ON CONFLICT (day, key) DO UPDATE SET used = u.used + $2::int WHERE u.used + $2::int <= $3::int
       RETURNING used`, [`${period}:${key}`, amount, max]);
    if (!rows.length) return { ok: false, key, used: max };
    last = { ok: true, key, used: Number(rows[0].used) };
  }
  return last;
}

/** Endereço de email num limite: só uma impressão, nunca o endereço. */
export const limitKeyFor = (value: string) => createHash("sha256").update(value.trim().toLowerCase()).digest("hex").slice(0, 24);
