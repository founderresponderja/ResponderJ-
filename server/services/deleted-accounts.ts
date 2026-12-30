// 30/12/2026 (decisão do Luís): apagar a conta e voltar a criá-la dava sempre 15 respostas novas. Ao apagar uma conta Gratuita
// a meio do mês fica uma impressão digital do email (com a chave do servidor: não permite recuperá-lo), quantas respostas
// restavam e o dia em que renovavam, no máximo 30 dias depois. Só serve para a conta nova continuar esse mês.
// Vive em daily_usage: `day` é o dia da renovação e `used` as respostas que restam. A limpeza diária apaga-a nesse dia.
import { createHmac } from "node:crypto";
import { sql } from "drizzle-orm";
import { PLANS, TEXTS_PER_RESPONSE, normalizePlan } from "../../shared/plans.js";
import { db } from "../db.js";
import { textLimit } from "./text-quota.js";

export const DELETED_ACCOUNT_DAYS = 30;
export const DELETED_ACCOUNT_PREFIX = "conta-apagada:";

/** A caixa de correio por trás do endereço: `ana+1@` é a de `ana@`, e o Gmail ignora os pontos. */
export function mailboxOf(email: string): string {
  const [, local = "", domain = ""] = /^(.*)@([^@]*)$/.exec(email.trim().toLowerCase()) || [];
  const base = local.split("+")[0] || local;
  return domain === "gmail.com" || domain === "googlemail.com" ? `${base.replaceAll(".", "")}@gmail.com` : `${base}@${domain}`;
}

const markOf = (email: string) => {
  const secret = process.env.ENCRYPTION_KEY || process.env.CLERK_SECRET_KEY;
  return secret ? DELETED_ACCOUNT_PREFIX + createHmac("sha256", secret).update(`conta-apagada|${mailboxOf(email)}`).digest("hex").slice(0, 40) : null;
};

/** Dentro da transação que apaga a conta, antes de a apagar. */
export async function rememberFreeUse(tx: Pick<typeof db, "execute">, userId: number, now = new Date()): Promise<void> {
  const { rows } = await tx.execute(sql`
    SELECT id, email, credits, credits_used_this_period AS "creditsUsedThisPeriod", subscription_plan AS "subscriptionPlan", selected_plan AS "selectedPlan",
           to_char(current_period_start, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "currentPeriodStart", to_char(current_period_end, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "currentPeriodEnd"
      FROM users WHERE id = ${userId} FOR UPDATE`);
  const user = rows[0] as any;
  const key = user?.email ? markOf(String(user.email)) : null;
  if (!key) return;
  // Quem paga e apaga a conta fica como quem cancela: passa ao Gratuito com as respostas do mês, mesmo que antes tivesse uma marca.
  if (normalizePlan(user.subscriptionPlan || user.selectedPlan) !== "trial") { await tx.execute(sql`DELETE FROM daily_usage WHERE key = ${key}`); return; }
  if (!user.currentPeriodEnd) return;
  const until = new Date(Math.min(new Date(user.currentPeriodEnd).getTime(), now.getTime() + DELETED_ACCOUNT_DAYS * 86_400_000));
  if (until <= now) return; // o mês já acabou: ia renovar

  const texts = textLimit(user, now);
  const used = await tx.execute(sql`SELECT used FROM daily_usage WHERE key = ${`${texts.period}:${texts.key}`} AND day = ${texts.since}::date`);
  const left = Math.max(0, Math.min(Number(user.credits || 0), Math.ceil((texts.max - Number((used.rows[0] as any)?.used || 0)) / TEXTS_PER_RESPONSE)));
  if (left >= PLANS.trial.monthlyResponses) return; // não gastou nada: não há o que guardar
  await tx.execute(sql`INSERT INTO daily_usage AS u (day, key, used) VALUES (${until.toISOString().slice(0, 10)}::date, ${key}, ${left})
    ON CONFLICT (day, key) DO UPDATE SET used = LEAST(u.used, EXCLUDED.used)`);
}

/** Conta nova: as respostas que restavam a uma conta apagada com o mesmo email, e quando renovam. */
export async function freeUseLeft(email: string): Promise<{ credits: number; renewsAt: Date } | null> {
  const key = markOf(email);
  if (!key) return null;
  const { rows } = await db.execute(sql`SELECT used, to_char(day, 'YYYY-MM-DD') AS day FROM daily_usage
    WHERE key = ${key} AND day > (now() AT TIME ZONE 'UTC')::date ORDER BY used, day DESC LIMIT 1`);
  const row = rows[0] as any;
  return row ? { credits: Number(row.used), renewsAt: new Date(`${row.day}T00:00:00Z`) } : null;
}
