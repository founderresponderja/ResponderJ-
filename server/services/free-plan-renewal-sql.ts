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

// Plano pago dado no backoffice (sem Stripe) até uma data distante, como no piloto: respostas novas todos os meses. Sem isto,
// as do primeiro mês tinham de chegar até ao fim ($1 = respostas de cada plano, em JSON).
// O início avança todos os meses completos de uma vez: uma noite falhada não muda o dia, e um início antigo não enche a conta
// em noites seguidas. (Quem começou a 29, 30 ou 31 passa ao último dia do mês mais curto e fica nesse dia.)
// Os bónus já dados no mês novo ficam: quem os deu à tarde não os perde às 3 da manhã.
export const GIVEN_PLAN_RENEWAL_SQL = `
  UPDATE users u
     SET credits = GREATEST(0, ($1::jsonb ->> u.subscription_plan)::int + COALESCE((
           SELECT sum(t.amount) FROM credit_transactions t WHERE t.user_id = u.id AND t.type <> 'usage' AND t.created_at >= n.inicio), 0)::int),
         credits_used_this_period = 0, current_period_start = n.inicio
    FROM (SELECT id, current_period_start + make_interval(months => GREATEST(1, (extract(year FROM idade) * 12 + extract(month FROM idade))::int)) AS inicio
            FROM (SELECT id, current_period_start, age(now()::timestamp, current_period_start) AS idade FROM users) x) n
   WHERE n.id = u.id
     AND u.stripe_subscription_id IS NULL
     AND COALESCE(u.is_admin, false) = false
     AND COALESCE(u.is_super_admin, false) = false
     AND COALESCE(u.is_sandbox, false) = false
     AND u.subscription_plan <> 'trial'
     AND $1::jsonb ? u.subscription_plan
     AND u.current_period_end > now()
     AND u.current_period_start <= now() - interval '1 month'
  RETURNING u.id`;
