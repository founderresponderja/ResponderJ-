// RJ-13.7 (decisão de 21/12/2026): plano Gratuito para sempre, 15 respostas IA por mês,
// sem redes sociais e sem Livro de Reclamações (só a partir do Essencial).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { PLANS, hasComplaints, nextMonthlyRenewal, freePlanRenewal } from "../shared/plans.ts";
import { FREE_PLAN_RENEWAL_SQL } from "../server/services/free-plan-renewal-sql.ts";
import { lifecycleEmailsFor } from "../server/services/lifecycle-logic.ts";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("Gratuito: 15 respostas, sem redes sociais, sem Livro de Reclamações; pagos com reclamações", () => {
  assert.equal(PLANS.trial.monthlyResponses, 15);
  assert.equal(PLANS.trial.monthlySocialGenerations, 0);
  assert.equal(hasComplaints("trial"), false);
  for (const p of ["starter", "pro", "agency"]) assert.equal(hasComplaints(p), true, p);
  assert.equal(PLANS.trial.label, "Gratuito");
});

test("renovação no mesmo dia do mês seguinte (31/01 → 28/02; 31/12 → 31/01)", () => {
  assert.equal(nextMonthlyRenewal(new Date("2026-12-21T10:00:00Z")).toISOString(), "2027-01-21T10:00:00.000Z");
  assert.equal(nextMonthlyRenewal(new Date("2027-01-31T10:00:00Z")).toISOString(), "2027-02-28T10:00:00.000Z");
  assert.equal(nextMonthlyRenewal(new Date("2028-01-31T10:00:00Z")).toISOString(), "2028-02-29T10:00:00.000Z");
  assert.equal(nextMonthlyRenewal(new Date("2026-12-31T10:00:00Z")).toISOString(), "2027-01-31T10:00:00.000Z");
});

test("freePlanRenewal: só renova quem não paga, com o mês acabado", () => {
  const now = new Date("2026-12-21T03:00:00Z");
  const ontem = new Date("2026-12-20T03:00:00Z"), amanha = new Date("2026-12-22T03:00:00Z");
  assert.equal(freePlanRenewal({ subscriptionPlan: "trial", currentPeriodEnd: amanha }, now), null);
  const r = freePlanRenewal({ subscriptionPlan: "trial", currentPeriodEnd: ontem }, now);
  assert.equal(r?.credits, 15);
  assert.equal(r?.currentPeriodEnd.toISOString(), "2027-01-21T03:00:00.000Z");
  assert.ok(freePlanRenewal({ subscriptionPlan: "trial", currentPeriodEnd: null }, now), "contas antigas sem data");
  assert.equal(freePlanRenewal({ subscriptionPlan: "pro", stripeSubscriptionId: "sub_1", currentPeriodEnd: ontem }, now), null);
  assert.equal(freePlanRenewal({ subscriptionPlan: "trial", isAdmin: true, currentPeriodEnd: ontem }, now), null);
  assert.equal(freePlanRenewal({ subscriptionPlan: "pro", currentPeriodEnd: ontem }, now)?.subscriptionPlan, "trial", "plano dado à mão e acabado passa ao Gratuito");
});

test("consulta real (Postgres): faz o mesmo que freePlanRenewal", async () => {
  const pg = new PGlite();
  await pg.exec(`
    CREATE TABLE users (id serial PRIMARY KEY, subscription_plan text, selected_plan text, credits integer,
      credits_used_this_period integer, current_period_start timestamp, current_period_end timestamp,
      stripe_subscription_id text, is_admin boolean, is_super_admin boolean, is_sandbox boolean);
    INSERT INTO users (subscription_plan, credits, credits_used_this_period, current_period_end, stripe_subscription_id, is_admin) VALUES
      ('trial', 0, 15, now() - interval '1 day', NULL, NULL),    -- 1: Gratuito com o mês acabado → renova
      ('trial', 3, 12, now() + interval '5 days', NULL, NULL),   -- 2: ainda dentro do mês → igual
      ('trial', 0, 10, NULL, NULL, NULL),                        -- 3: conta antiga sem data → renova
      ('pro', 10, 140, now() - interval '1 day', 'sub_x', NULL), -- 4: paga no Stripe → igual
      ('trial', 0, 0, now() - interval '1 day', NULL, true),     -- 5: administrador → igual
      ('starter', 5, 45, now() - interval '1 day', NULL, NULL);  -- 6: plano dado à mão e acabado → Gratuito
  `);
  const { rows } = await pg.query<{ id: number }>(FREE_PLAN_RENEWAL_SQL, [15, null]);
  assert.deepEqual(rows.map((r) => r.id).sort(), [1, 3, 6]);
  // Demonstrações (22/12/2026): as dos planos pagos não têm Stripe e passavam todas ao Gratuito; a do Gratuito renova.
  await pg.exec(`INSERT INTO users (id, subscription_plan, credits, current_period_end, is_sandbox) VALUES
    (90, 'agency', 85, now() - interval '1 day', true), (91, 'trial', 0, now() - interval '1 day', true)`);
  assert.deepEqual((await pg.query<{ id: number }>(FREE_PLAN_RENEWAL_SQL, [15, null])).rows.map((r) => r.id), [91]);
  assert.equal((await pg.query<any>("SELECT subscription_plan FROM users WHERE id = 90")).rows[0].subscription_plan, "agency");
  await pg.exec("DELETE FROM users WHERE id >= 90");
  const all = (await pg.query<any>("SELECT id, subscription_plan, credits, credits_used_this_period, current_period_end > now() + interval '27 days' AS mes FROM users ORDER BY id")).rows;
  for (const id of [1, 3, 6]) assert.deepEqual(all[id - 1], { id, subscription_plan: "trial", credits: 15, credits_used_this_period: 0, mes: true });
  assert.equal(all[1].credits, 3);
  assert.equal(all[3].subscription_plan, "pro");
  assert.equal(all[4].credits, 0);
  // Segunda corrida no mesmo dia não volta a dar respostas.
  assert.equal((await pg.query(FREE_PLAN_RENEWAL_SQL, [15, null])).rows.length, 0);
  // Só uma conta (ao abrir a app): não mexe nas outras.
  await pg.exec("UPDATE users SET current_period_end = now() - interval '1 day' WHERE id IN (1, 3)");
  assert.deepEqual((await pg.query<{ id: number }>(FREE_PLAN_RENEWAL_SQL, [15, 3])).rows.map((r) => r.id), [3]);
  assert.equal((await pg.query<any>("SELECT current_period_end < now() AS acabado FROM users WHERE id = 1")).rows[0].acabado, true);
});

test("Livro de Reclamações: o Gratuito recebe 402 com código; pagos e administradores passam", async () => {
  const { requireComplaintsPlan, COMPLAINTS_PLAN_MESSAGE } = await import("../server/services/complaints-plan.ts");
  const run = (user: any) => {
    let status = 200, body: any = null, passed = false;
    const res = { status(s: number) { status = s; return this; }, json(b: any) { body = b; return this; } };
    requireComplaintsPlan({ user }, res, () => { passed = true; });
    return { status, body, passed };
  };
  const free = run({ subscriptionPlan: "trial" });
  assert.equal(free.status, 402);
  assert.equal(free.passed, false);
  assert.equal(free.body.code, "complaints_plan_required");
  assert.equal(free.body.message, COMPLAINTS_PLAN_MESSAGE);
  assert.equal(run({ subscriptionPlan: "starter" }).passed, true);
  assert.equal(run({ subscriptionPlan: "trial", isAdmin: true }).passed, true);
  const route = read("server/routes/complaints.ts");
  for (const r of ['"/address"', '"/test-connection"', '"/paper/read"', '"/paper/pdf"', '"/paper"']) {
    assert.match(route, new RegExp(`router\\.(get|post)\\(${r.replace(/\//g, "\\/")}, requireAuth, requireComplaintsPlan`), r);
  }
});

test("sem emails de fim de teste e sem «7 dias» nos ecrãs", () => {
  assert.deepEqual(lifecycleEmailsFor({ email: "a@b.pt", subscriptionPlan: "trial", currentPeriodEnd: new Date(Date.now() + 30 * 3600e3) }), []);
  for (const f of ["components/LandingPage.tsx", "components/AboutPage.tsx", "components/PricingPage.tsx", "App.tsx", "utils/translations.ts", "server/services/email-sequence-service.ts", "components/TermsAndConditionsPage.tsx", "index.html", "components/BlogPage.tsx", "server/services/sofia-public.ts", "server/sofia/sofia-logic.ts", "components/MainApp.tsx"]) {
    assert.doesNotMatch(read(f), /7 dias grátis|7 days free|7 días gratis|período gratuito de 7 dias|teste de 7 dias|plano Experimental|Experimental plan|plan Experimental|7 dias, sem cartão|7 days, no card|7 días, sin tarjeta|Testar Grátis|Start Free Trial|Prueba Gratis|Teste grátis, sem cartão|Free trial, no card|Prueba gratis, sin tarjeta|período experimental|periodo de prueba/, f);
  }
  assert.match(read("api/cron/sync-reviews.ts"), /renewFreePlans/);
  assert.match(read("server/routes/billing.ts"), /renewFreePlanFor\(Number\(user\.id\)\)/);
});

// Revisão do #193.
test("Stripe: um cancelamento repetido ou fora de ordem não volta a dar as 15 respostas", async () => {
  const { revokesToFree } = await import("../server/services/billing-logic.ts");
  assert.equal(revokesToFree({ stripeSubscriptionId: "sub_1", subscriptionPlan: "pro" }, "sub_1"), true);
  assert.equal(revokesToFree({ stripeSubscriptionId: "sub_2", subscriptionPlan: "pro" }, "sub_1"), false, "subscrição antiga");
  assert.equal(revokesToFree({ stripeSubscriptionId: null, subscriptionPlan: "trial" }, "sub_1"), false, "já no Gratuito");
  assert.equal(revokesToFree({ stripeSubscriptionId: null, subscriptionPlan: "starter" }, "sub_1"), true);
  const svc = read("server/services/billing-service.ts");
  assert.equal((svc.match(/revokesToFree\(user, subscription\.id\)/g) || []).length, 2, "updated (revoke) e deleted");
});

test("redes sociais: o Gratuito recebe 402 antes de qualquer IA, /translate e /trends incluídos", async () => {
  const { requireSocialPlan, SOCIAL_AI_PATHS } = await import("../server/services/social-plan.ts");
  const run = (user: any) => {
    let status = 200, body: any = null, passed = false;
    const res = { status(s: number) { status = s; return this; }, json(b: any) { body = b; return this; } };
    requireSocialPlan({ user }, res, () => { passed = true; });
    return { status, body, passed };
  };
  const free = run({ subscriptionPlan: "trial" });
  assert.equal(free.status, 402);
  assert.equal(free.body.code, "social_plan_required");
  assert.equal(run({ subscriptionPlan: "starter" }).passed, true);
  assert.equal(run({ subscriptionPlan: "trial", isAdmin: true }).passed, true);
  const route = read("server/routes/social.ts");
  assert.match(route, /router\.post\(SOCIAL_AI_PATHS, requireSocialPlan\)/);
  for (const p of route.matchAll(/router\.post\("([^"]+)"/g)) {
    if (/^\/(generate|from-review|translate|image|trends|carousel)/.test(p[1])) assert.ok(SOCIAL_AI_PATHS.includes(p[1]), p[1]);
  }
});

test("Livro de Reclamações por outras portas: Sofia, teste mensal e mensagens traduzidas", () => {
  assert.match(read("server/sofia/tools.ts"), /if \(!u\.isAdmin && !u\.isSuperAdmin && !hasComplaints\([^)]*\)\) \{\s*return \{ available: false/);
  assert.match(read("server/services/complaint-service.ts"), /subscriptionPlan\} IS DISTINCT FROM 'trial'/);
  const msgs = read("server/i18n/messages.ts");
  assert.match(msgs, /"As redes sociais estão disponíveis a partir do plano Essencial\.":/);
  assert.match(read("App.tsx"), /data\?\.error \|\| data\?\.message \|\| tr\('Não foi possível abrir o Stripe\./);
  assert.doesNotMatch(read("server/services/account-logic.ts"), /trial: "Experiência"/);
});
