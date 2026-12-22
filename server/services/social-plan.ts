// RJ-13.7 (decisão de 21/12/2026): as redes sociais com IA só existem a partir do plano Essencial.
// Fica à parte das rotas para o teste correr sem base de dados.
import { PLANS, normalizePlan } from "../../shared/plans.js";

export const SOCIAL_PLAN_MESSAGE = "As redes sociais estão disponíveis a partir do plano Essencial.";

/** Pedidos que custam dinheiro: IA, pesquisa paga e armazenamento (ver o histórico e o calendário continua aberto). */
export const SOCIAL_AI_PATHS = ["/media/upload-url", "/generate", "/from-review", "/translate", "/image", "/trends", "/carousel", "/carousel/:id/slides/:index/image"];

export function requireSocialPlan(req: any, res: any, next: () => void) {
  const u = req.user || {};
  const plan = PLANS[normalizePlan(u.subscriptionPlan || u.selectedPlan)];
  if (u.isAdmin || u.isSuperAdmin || (plan?.monthlySocialGenerations ?? 0) > 0) return next();
  return res.status(402).json({ code: "social_plan_required", message: SOCIAL_PLAN_MESSAGE });
}
