// Travão dos gastos com a IA, que é paga no fim do mês e sem teto do lado da Google (os orçamentos dela só avisam).
//  - cada conta tem um máximo de pedidos por dia, folgado para quem trabalha e curto para um programa a repetir;
//  - tudo junto tem um máximo de unidades por dia, com aviso aos operadores aos 80 %. Os textos e as imagens e vídeos
//    têm totais separados, e nenhuma conta gasta mais de um terço de um total: um cliente nunca cala a IA dos outros.
// Todos os clientes do Gemini passam por aqui (withAiBudget), por isso nenhuma rota nova fica de fora.
import { AsyncLocalStorage } from "node:async_hooks";
import { PLANS, normalizePlan } from "../../shared/plans.js";
import { giveBack, spendDaily } from "./daily-limits.js";
import { alertOperators } from "./operator-alert.js";
import { isAiBusy } from "./social-media-logic.js";

/**
 * Uma unidade é um texto. Os pesos seguem a ordem de grandeza do preço de cada pedido. Um vídeo são duas partes e
 * paga as duas no início: a segunda nunca é recusada, e não se perde a primeira.
 */
const UNITS = { texto: 1, pesquisa: 5, imagem: 10, video: 300 } as const;
export type AiKind = keyof typeof UNITS;

const TOTALS = {
  texto: { setting: "AI_DAILY_UNITS_MAX", max: 3000, name: "A IA", paused: "A IA está em pausa por hoje. Volte a tentar amanhã.", account: "Chegou ao limite diário de pedidos à IA. Volte a tentar amanhã." },
  media: {
    setting: "AI_DAILY_MEDIA_MAX", max: 9000, name: "A IA das imagens e dos vídeos", paused: "As imagens e os vídeos com IA estão em pausa por hoje. Volte a tentar amanhã.",
    account: "Chegou ao limite diário de imagens e vídeos com IA. Volte a tentar amanhã.",
  },
} as const;

/** Quem gasta neste pedido. */
export interface AiAccount { key: string; max: number; /** Mensagem para o ecrã, se o teto travou este pedido. */ blocked?: string }
const current = new AsyncLocalStorage<AiAccount>();
export const runWithAiAccount = <T,>(account: AiAccount, fn: () => T): T => current.run(account, fn);
export const aiBlockedMessage = (): string | null => current.getStore()?.blocked ?? null;
/** Quem segue sem a IA (com um valor por omissão) chama isto: se falhar mais à frente, a razão é outra. */
export const forgetAiBlock = (): void => { const account = current.getStore(); if (account) account.blocked = undefined; };

/** Duas vezes as respostas do mês, num só dia, com um mínimo de 40 (refazer, traduzir e a Sofia também contam). */
export function aiCallsPerDay(user: { subscriptionPlan?: string | null; selectedPlan?: string | null } | null | undefined): number {
  return Math.max(40, 2 * PLANS[normalizePlan(user?.subscriptionPlan || user?.selectedPlan)].monthlyResponses);
}
export const aiAccountFor = (user: any): AiAccount => ({
  key: `ia:conta:${Number(user?.id)}`,
  max: user?.isAdmin || user?.isSuperAdmin ? Math.max(300, aiCallsPerDay(user)) : aiCallsPerDay(user),
});
/** Sofia da página inicial: sem sessão, um teto para todos os visitantes juntos. */
export const publicAiAccount = (): AiAccount => ({ key: "ia:sofia-publica", max: Number(process.env.AI_DAILY_PUBLIC_MAX) || 300 });

export class AiLimitError extends Error { name = "AiLimitError"; }

/** Gasta e devolve o que gastou, para se poder repor se a Google recusar o pedido sem o fazer. */
async function spendAi(kind: AiKind) {
  const account = current.getStore();
  const pot = kind === "imagem" || kind === "video" ? "media" : "texto";
  const { setting, max: standard, name, paused, account: accountMessage } = TOTALS[pot];
  const units = UNITS[kind];
  const max = Number(process.env[setting]) || standard;
  const total = `ia:total:${pot}`;
  const limits = [
    ...(account ? [{ key: account.key, max: account.max }] : []),
    // Sem conta é o agendamento da noite (ou uma rota que se esqueceu de dizer quem gasta): no máximo metade.
    account ? { key: `${account.key}:${pot}`, max: Math.ceil(max / 3), amount: units } : { key: `ia:sem-conta:${pot}`, max: Math.ceil(max / 2), amount: units },
    { key: total, max, amount: units },
  ];
  const spent = await spendDaily(limits);
  const outOfTotal = !spent.ok && spent.key === total;
  if (spent.key === total && (outOfTotal || spent.used >= max * 0.8)) {
    await alertOperators(`${outOfTotal ? "ia-parada" : "ia-80"}:${pot}`, outOfTotal ? `${name} parou por hoje` : `${name} já gastou 80 % do teto de hoje`,
      `Unidades de hoje: ${spent.used} de ${max} (um texto vale 1, uma imagem 10, um vídeo 300).\n\n`
      + `Se for uso normal, suba ${setting} nas variáveis da Vercel. Se não for, veja no backoffice que conta está a gastar.`);
  }
  if (spent.ok) return limits;
  const message = outOfTotal ? paused : accountMessage;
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
  const spendAndAsk = async <R,>(kind: AiKind, ask: () => Promise<R>): Promise<R> => {
    const limits = await spendAi(kind);
    try { return await ask(); } catch (error) {
      // Sem capacidade na Google: não fez nem cobrou nada, e as novas tentativas não podem gastar o dia do cliente.
      if (isAiBusy(error)) await giveBack(limits).catch(() => undefined);
      throw error;
    }
  };
  models.generateContent = (p: any) => spendAndAsk(kindOf(p), () => content(p));
  if (models.generateVideos) {
    const videos = models.generateVideos.bind(models);
    // Com `video`, é a segunda parte de um vídeo já pago.
    models.generateVideos = async (p: any) => (p?.video ? videos(p) : spendAndAsk("video", () => videos(p)));
  }
  return client;
}
