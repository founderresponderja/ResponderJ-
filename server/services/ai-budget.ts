// Travão dos gastos com a IA, que é paga no fim do mês e sem teto do lado da Google (os orçamentos dela só avisam).
//  - cada conta tem um máximo de pedidos por dia, folgado para quem trabalha e curto para um programa a repetir;
//  - tudo junto tem um máximo de unidades por dia (AI_DAILY_UNITS_MAX), com aviso aos operadores aos 80 %.
// Todos os clientes do Gemini passam por aqui (withAiBudget), por isso nenhuma rota nova fica de fora.
import { AsyncLocalStorage } from "node:async_hooks";
import { PLANS, normalizePlan } from "../../shared/plans.js";
import { spendDaily, type DailyLimit } from "./daily-limits.js";
import { alertOperators } from "./operator-alert.js";

/** Uma unidade é um texto. Os pesos seguem a ordem de grandeza do preço de cada pedido. */
const UNITS = { texto: 1, pesquisa: 5, imagem: 10, video: 150 } as const;
export type AiKind = keyof typeof UNITS;

const totalUnitsPerDay = () => Number(process.env.AI_DAILY_UNITS_MAX) || 3000;
const TOTAL_KEY = "ia:total";

/** Quem gasta neste pedido. Sem conta (agendamento), só conta o total. */
export interface AiAccount { key: string; max: number; /** Mensagem para o ecrã, se o teto travou este pedido. */ blocked?: string }
const current = new AsyncLocalStorage<AiAccount>();
export const runWithAiAccount = <T,>(account: AiAccount, fn: () => T): T => current.run(account, fn);
export const aiBlockedMessage = (): string | null => current.getStore()?.blocked ?? null;

/** Duas vezes as respostas do mês, num só dia, com um mínimo de 40 (refazer, traduzir e a Sofia também contam). */
export function aiCallsPerDay(user: { subscriptionPlan?: string | null; selectedPlan?: string | null } | null | undefined): number {
  return Math.max(40, 2 * PLANS[normalizePlan(user?.subscriptionPlan || user?.selectedPlan)].monthlyResponses);
}
export const aiAccountFor = (user: any): AiAccount => ({ key: `ia:conta:${Number(user?.id)}`, max: aiCallsPerDay(user) });
/** Sofia da página inicial: sem sessão, um teto para todos os visitantes juntos. */
export const publicAiAccount = (): AiAccount => ({ key: "ia:sofia-publica", max: Number(process.env.AI_DAILY_PUBLIC_MAX) || 300 });

export const AI_ACCOUNT_LIMIT = "Chegou ao limite diário de pedidos à IA. Volte a tentar amanhã.";
export const AI_TOTAL_LIMIT = "A IA está em pausa por hoje. Volte a tentar amanhã.";
export class AiLimitError extends Error { name = "AiLimitError"; }

async function spendAi(kind: AiKind): Promise<void> {
  const account = current.getStore();
  const total = totalUnitsPerDay();
  const limits: DailyLimit[] = [{ key: TOTAL_KEY, max: total, amount: UNITS[kind] }];
  if (account) limits.unshift({ key: account.key, max: account.max });
  const spent = await spendDaily(limits);
  const outOfTotal = !spent.ok && spent.key === TOTAL_KEY;
  if (outOfTotal || spent.used >= total * 0.8) {
    await alertOperators(outOfTotal ? "ia-parada" : "ia-80", outOfTotal ? "A IA parou por hoje" : "A IA já gastou 80 % do teto de hoje",
      `Unidades de hoje: ${spent.used} de ${total} (um texto vale 1, uma imagem 10, um vídeo 150).\n\n`
      + "Se for uso normal, suba AI_DAILY_UNITS_MAX nas variáveis da Vercel. Se não for, veja no backoffice que conta está a gastar.");
  }
  if (spent.ok) return;
  const message = outOfTotal ? AI_TOTAL_LIMIT : AI_ACCOUNT_LIMIT;
  if (account) account.blocked = message;
  throw new AiLimitError(message);
}

const kindOf = (p: any): AiKind => {
  if (/image/i.test(String(p?.model)) || p?.config?.responseModalities?.includes?.("IMAGE")) return "imagem";
  return Array.isArray(p?.config?.tools) && p.config.tools.some((t: any) => t?.googleSearch) ? "pesquisa" : "texto";
};

/** Passa todos os pedidos de um cliente do Gemini pelo travão. */
export function withAiBudget<T extends { models: any }>(client: T): T {
  const { models } = client;
  const content = models.generateContent.bind(models);
  models.generateContent = async (p: any) => { await spendAi(kindOf(p)); return content(p); };
  if (models.generateVideos) {
    const videos = models.generateVideos.bind(models);
    models.generateVideos = async (p: any) => { await spendAi("video"); return videos(p); };
  }
  return client;
}
