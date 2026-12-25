// RJ-13.7: renovação mensal do plano Gratuito ($1 = respostas por mês; $2 = só esta conta, ou NULL para todas).
// Ver free-plan-renewal.ts. As condições ficam no UPDATE para não apanhar um webhook do Stripe a meio.
// As contas de demonstração dos planos pagos não têm Stripe: sem a exceção, passavam todas ao Gratuito.
export const FREE_PLAN_RENEWAL_SQL = `
  UPDATE users
     SET subscription_plan = 'trial', selected_plan = 'trial',
         credits = $1, credits_used_this_period = 0,
         current_period_start = now(), current_period_end = now() + interval '1 month'
   WHERE stripe_subscription_id IS NULL
     AND COALESCE(is_admin, false) = false
     AND COALESCE(is_super_admin, false) = false
     AND NOT (COALESCE(is_sandbox, false) AND COALESCE(subscription_plan, 'trial') <> 'trial')
     AND (current_period_end IS NULL OR current_period_end <= now())
     AND ($2::integer IS NULL OR id = $2::integer)
  RETURNING id`;

// Plano pago dado no backoffice (sem Stripe) até uma data distante, como no piloto: respostas novas todos os meses, no dia em
// que começou. Sem isto, as do primeiro mês tinham de chegar até ao fim ($1 = respostas de cada plano, em JSON).
// Os meses contam-se do início, por isso uma noite falhada não desloca o dia.
export const GIVEN_PLAN_RENEWAL_SQL = `
  UPDATE users
     SET credits = ($1::jsonb ->> subscription_plan)::int, credits_used_this_period = 0,
         current_period_start = current_period_start + interval '1 month'
   WHERE stripe_subscription_id IS NULL
     AND COALESCE(is_admin, false) = false
     AND COALESCE(is_super_admin, false) = false
     AND COALESCE(is_sandbox, false) = false
     AND subscription_plan <> 'trial'
     AND $1::jsonb ? subscription_plan
     AND current_period_end > now()
     AND current_period_start <= now() - interval '1 month'
  RETURNING id`;
