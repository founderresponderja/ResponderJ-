// RJ-7.3: limpeza diária dos dados que já passaram do prazo (chamada pelo agendamento diário).
// As contas gratuitas inativas são contadas aqui; o aviso e o apagamento estão em inactive-accounts.ts.
import { sql } from "drizzle-orm";
import { db } from "../db.js";
import { DELETED_ACCOUNT_PREFIX } from "./deleted-accounts.js";
import { cutoffs } from "./retention-logic.js";

const count = (r: any) => Number(r?.rowCount ?? r?.rows?.length ?? 0);

export async function runRetention(now = new Date()) {
  const c = cutoffs(now);
  const deleted: Record<string, number> = {};
  const run = async (key: string, query: any) => {
    try { deleted[key] = count(await db.execute(query)); }
    catch (err: any) { deleted[key] = -1; console.error(`[retention] ${key} failed:`, err?.message); }
  };

  await run("appErrors", sql`DELETE FROM app_errors WHERE COALESCE(resolved_at, last_seen) < ${c.appErrors}`);
  await run("stripeEvents", sql`DELETE FROM stripe_events WHERE received_at < ${c.stripeEvents}`);
  await run("invitations", sql`DELETE FROM agency_invitations
    WHERE (status <> 'pending' AND COALESCE(accepted_at, created_at) < ${c.invitations})
       OR (expires_at < ${c.invitations})`);
  await run("oauthStates", sql`DELETE FROM oauth_states WHERE expires_at < ${c.oauthStates}`);
  await run("incidents", sql`DELETE FROM incidents WHERE resolved_at IS NOT NULL AND resolved_at < ${c.incidents}`);
  await run("emailLog", sql`DELETE FROM email_log WHERE sent_at < ${c.emailLog}`);
  await run("auditLog", sql`DELETE FROM admin_audit_log WHERE created_at < ${c.auditLog}`);
  await run("socialImages", sql`DELETE FROM social_images WHERE created_at < ${c.socialImages}`);
  await run("dailyUsage", sql`DELETE FROM daily_usage WHERE day < ${c.dailyUsage}::date`);
  // Marca de uma conta Gratuita apagada: só serve até ao dia em que as respostas renovavam (deleted-accounts.ts).
  await run("deletedAccounts", sql`DELETE FROM daily_usage WHERE key LIKE ${`${DELETED_ACCOUNT_PREFIX}%`} AND day <= ${now}::date`);
  await run("rateWindows", sql`DELETE FROM daily_usage WHERE key LIKE 'janela:%' AND day < ${new Date(now.getTime() - 86_400_000)}::date`);
  await run("aiVisibilityRuns", sql`DELETE FROM ai_visibility_runs WHERE created_at < ${c.aiVisibilityRuns}`);

  let inactiveFreeAccounts = 0;
  try {
    const r: any = await db.execute(sql`SELECT count(*)::int AS n FROM users
      WHERE COALESCE(subscription_plan, 'trial') IN ('trial', 'free')
        AND COALESCE(last_login_at, created_at) < ${c.inactiveFreeAccounts}
        AND email NOT LIKE '%@sandbox.responderja.invalid'`);
    inactiveFreeAccounts = Number(r?.rows?.[0]?.n ?? 0);
  } catch (err: any) {
    inactiveFreeAccounts = -1;
    console.error("[retention] inactive accounts count failed:", err?.message);
  }

  console.log("[retention]", JSON.stringify({ deleted, inactiveFreeAccounts }));
  return { deleted, inactiveFreeAccounts };
}
