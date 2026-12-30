// 30/12/2026 (decisão do Luís): gerar e refazer não gastam créditos, só aceitar. Sem máximo, quem copiasse os textos sem
// os aceitar tinha muito mais do que o plano inclui. O máximo é TEXTS_PER_RESPONSE por cada resposta do mês, bónus incluídos.
import { TEXTS_PER_RESPONSE, monthlyCycleStart, normalizePlan } from "../../shared/plans.js";
import { giveBack, spendDaily, type DailyLimit } from "./daily-limits.js";

export const TEXT_LIMIT = {
  code: "text_limit",
  message: "Já usou todos os textos deste mês: 3 por cada resposta do plano. Aceite um dos que já criou, ou espere pela renovação das respostas.",
} as const;

export interface TextUser {
  id: number;
  credits?: number | null;
  creditsUsedThisPeriod?: number | null;
  currentPeriodStart?: Date | string | null;
  subscriptionPlan?: string | null;
  selectedPlan?: string | null;
  isAdmin?: boolean | null;
  isSuperAdmin?: boolean | null;
}

export function textLimit(user: TextUser, now = new Date()): DailyLimit {
  const replies = Number(user.credits || 0) + Number(user.creditsUsedThisPeriod || 0);
  // O Gratuito só recomeça quando as respostas renovam mesmo; os outros podem ter um período maior do que um mês (anual).
  const plan = normalizePlan(user.subscriptionPlan || user.selectedPlan);
  const free = plan === "trial";
  const start = free && user.currentPeriodStart ? new Date(user.currentPeriodStart) : monthlyCycleStart(user.currentPeriodStart, now);
  // Um contador por plano: quem desce a meio do mês não fica com respostas por usar e sem poder gerar.
  return { key: `textos:${Number(user.id)}:${plan}`, max: TEXTS_PER_RESPONSE * Math.max(1, replies), period: "ciclo", since: start.toISOString().slice(0, 10) };
}

/** Conta os textos antes de os pedir à IA (a extensão pede 3 de cada vez). `undo` devolve-os se a IA não os chegar a escrever. */
export async function spendText(user: TextUser, amount = 1): Promise<{ ok: boolean; undo: () => Promise<void> }> {
  if (user.isAdmin || user.isSuperAdmin) return { ok: true, undo: async () => {} };
  const limit = { ...textLimit(user), amount };
  const { ok } = await spendDaily([limit]);
  return { ok, undo: async () => { if (ok) await giveBack([limit]).catch((e: any) => console.warn("[textos] não devolvido:", e?.message)); } };
}
