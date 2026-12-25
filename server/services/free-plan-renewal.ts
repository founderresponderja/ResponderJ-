// RJ-13.7 (decisão do Luís a 21/12/2026): plano Gratuito para sempre, 15 respostas IA por mês.
// Corre no agendamento diário. Faz numa só consulta o que shared/plans.ts → freePlanRenewal descreve:
// - Gratuito com o mês acabado (ou sem data, contas antigas do teste de 7 dias): respostas novas;
// - plano pago sem subscrição do Stripe e com o período acabado: passa ao Gratuito.
// Administradores e contas com subscrição do Stripe ficam como estão.
// `now() + interval '1 month'` dá o mesmo dia do mês seguinte (31/01 → 28/02), como nextMonthlyRenewal.
// A consulta fica em free-plan-renewal-sql.ts (sem ligação à base) para o teste a correr em Postgres.
import { pool } from "../db.js";
import { PLANS } from "../../shared/plans.js";
import { FREE_PLAN_RENEWAL_SQL, GIVEN_PLAN_RENEWAL_SQL } from "./free-plan-renewal-sql.js";

// - plano pago dado no backoffice e ainda dentro da data: respostas novas todos os meses.
export async function renewFreePlans(): Promise<{ renewed: number; given: number }> {
  const { rows } = await pool.query(FREE_PLAN_RENEWAL_SQL, [PLANS.trial.monthlyResponses, null]);
  const monthly = Object.fromEntries(Object.values(PLANS).map((p) => [p.key, p.monthlyResponses]));
  const given = await pool.query(GIVEN_PLAN_RENEWAL_SQL, [JSON.stringify(monthly)]);
  return { renewed: rows.length, given: given.rows.length };
}

/** A mesma renovação para uma só conta, quando abre a app (não espera pelo agendamento das 03:00). */
export async function renewFreePlanFor(userId: number): Promise<boolean> {
  const { rows } = await pool.query(FREE_PLAN_RENEWAL_SQL, [PLANS.trial.monthlyResponses, userId]);
  return rows.length > 0;
}
