/**
 * Social · Vídeo com IA (Veo). Maqueta aprovada pelo Luís a 09/12/2026.
 * Decisões: Veo 3.1 Fast; 1 vídeo = 5 gerações; só Profissional (4 por mês) e Agência (15 por mês);
 * ~15 s numa só cena: um clipe de 8 s e uma extensão de 7 s (720p); redes Instagram, TikTok e Facebook.
 * Precisa do bucket do Social (os vídeos ficam lá 30 dias). Testes: tests/social-video.test.ts.
 */
import { PLANS, normalizePlan } from "./plans.js";

export const VIDEO_LIMITS = {
  /** Gerações do mês que um vídeo gasta. */
  cost: 5,
  clipSeconds: 8,
  extendSeconds: 7,
  /** Duração aproximada do vídeo final (8 + 7). */
  totalSeconds: 15,
  resolution: "720p",
  aspectRatios: ["9:16", "16:9"] as const,
  hintMax: 300,
  /** Um vídeo parado mais do que isto é dado como falhado (e não gasta gerações). */
  staleMinutes: 20,
  /** Intervalo entre perguntas do ecrã ao servidor. */
  pollSeconds: 10,
} as const;

export type VideoAspect = (typeof VIDEO_LIMITS.aspectRatios)[number];
export const VIDEO_NETWORKS = ["instagram", "tiktok", "facebook"] as const;
export type VideoStatus = "part1" | "extending" | "part2" | "done" | "failed";

type PlanUser = { subscriptionPlan?: string | null; selectedPlan?: string | null; isAdmin?: boolean | null; isSuperAdmin?: boolean | null };

/** Vídeos por mês no plano da conta (-1 = sem limite, administradores; 0 = sem vídeo). */
export function videoMonthlyCap(user: PlanUser): number {
  if (user?.isAdmin || user?.isSuperAdmin) return -1;
  return PLANS[normalizePlan(user?.subscriptionPlan || user?.selectedPlan)].socialVideosPerMonth;
}

export function videoNetworkAllowed(network: unknown): boolean {
  return (VIDEO_NETWORKS as readonly string[]).includes(String(network));
}

/**
 * Pode pedir mais um vídeo? `videosThisMonth` e `generationsUsed` não incluem o vídeo pedido.
 * O vídeo gasta VIDEO_LIMITS.cost gerações e um dos vídeos do mês.
 */
export function videoQuota(input: { cap: number; videosThisMonth: number; generationLimit: number; generationsUsed: number }):
  { allowed: true } | { allowed: false; reason: "plan" | "videos" | "generations" } {
  if (input.cap === 0) return { allowed: false, reason: "plan" };
  if (input.cap !== -1 && input.videosThisMonth >= input.cap) return { allowed: false, reason: "videos" };
  if (input.generationLimit !== -1 && input.generationsUsed + VIDEO_LIMITS.cost > input.generationLimit) return { allowed: false, reason: "generations" };
  return { allowed: true };
}

/** Texto do progresso para o ecrã. */
export function videoProgress(status: VideoStatus): { step: 1 | 2; done: boolean; failed: boolean } {
  if (status === "done") return { step: 2, done: true, failed: false };
  if (status === "failed") return { step: 1, done: false, failed: true };
  return { step: status === "part1" ? 1 : 2, done: false, failed: false };
}

export function videoFileName(base: string): string {
  const slug = String(base || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  return `${slug || "video"}-ia.mp4`;
}
