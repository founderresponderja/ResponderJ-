// Aviso por email aos operadores (super administradores), no máximo um por dia e por assunto.
import { pool } from "../db.js";
import { spendDaily } from "./daily-limits.js";
import { sendMail } from "./mailer.js";

export async function alertOperators(key: string, subject: string, text: string): Promise<void> {
  try {
    if (!(await spendDaily([{ key: `aviso:${key}`, max: 1 }])).ok) return;
    const { rows } = await pool.query("SELECT email FROM users WHERE is_super_admin = true AND is_active = true AND is_sandbox = false");
    for (const { email } of rows) await sendMail({ to: email, subject: `[Responder Já] ${subject}`, text: `${text}\n\nEste aviso sai no máximo uma vez por dia.` });
  } catch (error: any) {
    console.error(`[aviso] ${key}: não saiu:`, error?.message);
  }
}
