// Aviso por email aos operadores (super administradores), no máximo um por dia e por assunto.
import { pool } from "../db.js";
import { giveBack, spendDaily } from "./daily-limits.js";
import { sendMail } from "./mailer.js";

/**
 * Devolve false se não saiu para ninguém. Com `retry`, o aviso do dia não fica gasto e quem chamou tenta mais tarde; sem ele,
 * um Resend em baixo não pode atrasar todos os pedidos que passam por aqui (server/services/ai-budget.ts).
 */
export async function alertOperators(key: string, subject: string, text: string, opts: { retry?: boolean } = {}): Promise<boolean> {
  const limit = [{ key: `aviso:${key}`, max: 1 }];
  try {
    if (!(await spendDaily(limit)).ok) return true; // já saiu hoje
    const { rows } = await pool.query("SELECT email FROM users WHERE is_super_admin = true AND is_active = true AND is_sandbox = false");
    let sent = 0;
    for (const { email } of rows) if ((await sendMail({ to: email, subject: `[Responder Já] ${subject}`, text: `${text}\n\nEste aviso sai no máximo uma vez por dia.` })).ok) sent++;
    if (sent) return true;
    if (opts.retry) await giveBack(limit);
  } catch (error: any) {
    console.error(`[aviso] ${key}: não saiu:`, error?.message);
  }
  return false;
}
