// RJ-13.7 (decisão de 21/12/2026): o Livro de Reclamações só existe a partir do plano Essencial.
// À parte das rotas para o teste o poder correr sem base de dados.
import { hasComplaints } from "../../shared/plans.js";

export const COMPLAINTS_PLAN_MESSAGE = "O Livro de Reclamações está disponível a partir do plano Essencial.";

export function requireComplaintsPlan(req: any, res: any, next: () => void) {
  const u = req.user || {};
  if (u.isAdmin || u.isSuperAdmin || hasComplaints(u.subscriptionPlan || u.selectedPlan)) return next();
  return res.status(402).json({ code: "complaints_plan_required", message: COMPLAINTS_PLAN_MESSAGE });
}
