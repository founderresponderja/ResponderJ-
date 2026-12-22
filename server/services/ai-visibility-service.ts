// RJ-16.4 «Visibilidade na IA»: faz as perguntas ao Gemini com pesquisa Google e guarda o resultado do mês.
// Custo: 1 pedido com pesquisa Google por pergunta (até 3 por negócio e por mês), na conta Google pós-paga.
import { pool } from "../db.js";
import { PLANS, normalizePlan } from "../../shared/plans.js";
import { mainModel, requireGenAI, thinkingConfigFor } from "./genai-client.js";
import { withAiRetry } from "./social-media-logic.js";
import { DUE_TESTS_SQL, buildVisibilityPrompt, findMention, periodOf, type VisibilityResult } from "./ai-visibility-logic.js";

const withTimeout = <T,>(p: Promise<T>, ms: number): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([p, new Promise<T>((_, reject) => { timer = setTimeout(() => reject(new Error("timeout")), Math.max(1000, ms)); })])
    .finally(() => clearTimeout(timer)) as Promise<T>;
};

/** O plano da conta inclui estatísticas (Essencial, Profissional, Agência)? */
export const planAllowsVisibility = (plan: string | null | undefined) => PLANS[normalizePlan(plan)].features.hasAnalytics;

async function ask(question: string, est: { name: string; city?: string | null }, model: string): Promise<VisibilityResult> {
  const run = await withAiRetry((ms) => withTimeout(requireGenAI().models.generateContent({
    model,
    contents: buildVisibilityPrompt(question),
    config: { tools: [{ googleSearch: {} }], ...thinkingConfigFor(model) } as any,
  }), ms), { budgetMs: 40000 });
  return { question, ...findMention(String(run.value.text || ""), est.name, est.city || "") };
}

/** Corre o teste do mês para um negócio (as perguntas em paralelo). Não repete se já houver teste neste mês. */
export async function runVisibilityTest(est: { id: number; name: string; city?: string | null }, questions: string[], now = new Date()) {
  const period = periodOf(now);
  const model = mainModel();
  const started = Date.now();
  const results = await Promise.all(questions.map((q) => ask(q, est, model)));
  const { rows } = await pool.query(
    `INSERT INTO ai_visibility_runs (establishment_id, period, results, model) VALUES ($1, $2, $3, $4)
     ON CONFLICT (establishment_id, period) DO NOTHING RETURNING id, period, results, created_at AS "createdAt"`,
    [est.id, period, JSON.stringify(results), model],
  );
  console.log(JSON.stringify({ evt: "ai_visibility", establishmentId: est.id, questions: questions.length, appears: results.filter((r) => r.appears).length, ms: Date.now() - started }));
  return rows[0] || null;
}

/** Tarefa diária: negócios com perguntas e sem teste neste mês (no plano certo), até ao limite de tempo. */
export async function runDueVisibilityTests(opts: { deadline: number; now?: Date }) {
  const now = opts.now ?? new Date();
  const { rows } = await pool.query(
    DUE_TESTS_SQL,
    [periodOf(now)],
  );
  let done = 0, failed = 0, skipped = 0;
  for (const row of rows) {
    if (Date.now() > opts.deadline - 45000) break; // cada negócio pode levar até ~40 s
    if (!planAllowsVisibility(row.plan)) { skipped += 1; continue; }
    try { await runVisibilityTest({ id: row.id, name: row.name, city: row.city }, row.questions, now); done += 1; }
    catch (err: any) { failed += 1; console.error("[ai-visibility] falhou", row.id, err?.message || err); }
  }
  return { due: rows.length, done, failed, skipped };
}
