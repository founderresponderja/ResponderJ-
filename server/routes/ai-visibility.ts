// RJ-16.4 «Visibilidade na IA» (maqueta aprovada a 30/11/2026, só Gemini).
// GET /api/ai-visibility?establishmentId=&city=  -> perguntas, sugestões (para a cidade dada), último teste, anterior e próximo
// PUT /api/ai-visibility                    -> guarda cidade e perguntas; se ainda não houve teste este mês, faz o primeiro já
import { Router } from "express";
import { eq } from "drizzle-orm";
import { db, pool } from "../db.js";
import { establishments } from "../../shared/schema.js";
import { requireAuth } from "../auth.js";
import { generateRateLimit } from "../middleware/security.js";
import { countAppears, nextNightDate, nextRunDate, periodOf, suggestedQuestions, validateSettings } from "../services/ai-visibility-logic.js";
import { planAllowsVisibility, runVisibilityTest } from "../services/ai-visibility-service.js";

const router = Router();
router.use(requireAuth);

async function ownedEstablishment(userId: number, requested: unknown) {
  const rows = await db.select().from(establishments).where(eq(establishments.userId, userId));
  const id = requested ? Number(requested) : rows[0]?.id;
  return rows.find((r) => r.id === id) ?? null;
}

const userPlan = (user: any) => user?.isAdmin || user?.isSuperAdmin ? "agency" : (user?.subscriptionPlan || user?.selectedPlan);
const langOf = (v: unknown): "pt" | "en" | "es" => (v === "en" || v === "es" ? v : "pt");

async function state(est: { id: number; name: string; type: string | null }, lang: "pt" | "en" | "es", allowed: boolean, cityForSuggestions?: string) {
  const [{ rows: s }, { rows: runs }] = await Promise.all([
    pool.query("SELECT city, questions FROM ai_visibility_settings WHERE establishment_id = $1", [est.id]),
    pool.query(`SELECT period::text AS period, results, created_at AS "createdAt" FROM ai_visibility_runs
                 WHERE establishment_id = $1 ORDER BY period DESC LIMIT 2`, [est.id]),
  ]);
  const city = s[0]?.city || "";
  const summary = (r: any) => (r ? { period: r.period, total: r.results.length, appears: countAppears(r.results) } : null);
  return {
    allowed,
    establishmentId: est.id,
    businessName: est.name,
    city,
    questions: s[0]?.questions || [],
    suggestions: suggestedQuestions(est.type, cityForSuggestions || city, lang),
    latest: runs[0] ? { ...runs[0], ...summary(runs[0]) } : null,
    previous: summary(runs[1]),
    nextRun: s[0]?.questions?.length && allowed && runs[0]?.period !== periodOf(new Date()) ? nextNightDate(new Date()) : nextRunDate(new Date()),
  };
}

router.get("/", async (req: any, res) => {
  const est = await ownedEstablishment(Number(req.user.id), req.query.establishmentId);
  if (!est) return res.status(404).json({ message: "Crie primeiro o perfil do negócio." });
  const cityQ = typeof req.query.city === "string" ? req.query.city.slice(0, 60) : undefined;
  res.json(await state(est, langOf(req.query.lang), planAllowsVisibility(userPlan(req.user)), cityQ));
});

router.put("/", generateRateLimit, async (req: any, res) => {
  const est = await ownedEstablishment(Number(req.user.id), req.body?.establishmentId);
  if (!est) return res.status(404).json({ message: "Crie primeiro o perfil do negócio." });
  if (!planAllowsVisibility(userPlan(req.user))) {
    return res.status(403).json({ message: "A Visibilidade na IA está nos planos Essencial, Profissional e Agência.", code: "plan_required" });
  }
  const input = validateSettings(req.body);
  if (input.ok === false) return res.status(400).json({ message: input.error });
  await pool.query(
    `INSERT INTO ai_visibility_settings (establishment_id, city, questions, updated_at) VALUES ($1, $2, $3, now())
     ON CONFLICT (establishment_id) DO UPDATE SET city = EXCLUDED.city, questions = EXCLUDED.questions, updated_at = now()`,
    [est.id, input.value.city || null, JSON.stringify(input.value.questions)],
  );
  // Primeiro teste logo a seguir (um por mês): o cliente vê o resultado sem esperar pelo dia 1.
  let firstRunError: string | null = null;
  const { rows } = await pool.query("SELECT 1 FROM ai_visibility_runs WHERE establishment_id = $1 AND period = $2", [est.id, periodOf(new Date())]);
  if (!rows.length) {
    try { await runVisibilityTest({ id: est.id, name: est.name, city: input.value.city }, input.value.questions); }
    catch (err: any) {
      console.error("[ai-visibility] primeiro teste falhou:", err?.message || err);
      firstRunError = "As perguntas ficaram guardadas, mas o teste falhou agora. Será feito na próxima noite.";
    }
  }
  res.json({ ...(await state(est, langOf(req.body?.lang), true)), firstRunError });
});

export default router;
