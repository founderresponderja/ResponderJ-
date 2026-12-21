// Social · Ideias em tendência (maqueta aprovada a 08/12/2026). Partilhado entre o ecrã e o servidor.

export const TREND_COUNTRIES = ["PT", "ES", "BR", "FR", "GB", "US", "DE", "IT"] as const;
export type TrendCountry = (typeof TREND_COUNTRIES)[number];

/** Nome do país em PT, EN e ES (o ecrã) e em inglês (o pedido à IA). */
export const COUNTRY_NAMES: Record<TrendCountry, { pt: string; en: string; es: string }> = {
  PT: { pt: "Portugal", en: "Portugal", es: "Portugal" },
  ES: { pt: "Espanha", en: "Spain", es: "España" },
  BR: { pt: "Brasil", en: "Brazil", es: "Brasil" },
  FR: { pt: "França", en: "France", es: "Francia" },
  GB: { pt: "Reino Unido", en: "United Kingdom", es: "Reino Unido" },
  US: { pt: "Estados Unidos", en: "United States", es: "Estados Unidos" },
  DE: { pt: "Alemanha", en: "Germany", es: "Alemania" },
  IT: { pt: "Itália", en: "Italy", es: "Italia" },
};

export const TREND_KINDS = ["week", "rising", "format", "date"] as const;
export type TrendKind = (typeof TREND_KINDS)[number];

export interface Trend { kind: TrendKind; title: string; why: string; postIdea: string }
export interface TrendSource { title: string; url: string }

/**
 * Decisão do Luís (08/12/2026): as tendências não gastam gerações. Desde a RJ-13.7 (21/12/2026) o plano
 * Gratuito não tem redes sociais e leva 402 antes de chegar aqui (server/services/social-plan.ts); o limite
 * freePerMonth fica só como segunda barreira. Em todos há travões contra abuso, que contam
 * também as pesquisas falhadas (a pesquisa Google tem custo): 20 por dia e 3 por minuto.
 */
export const TRENDS_LIMITS = { freePerMonth: 3, paidPerDay: 20, perMinute: 3 } as const;

export type TrendsQuota = { allowed: true; remaining: number } | { allowed: false; reason: "free_limit" | "daily" | "burst"; remaining: number };

export function trendsQuota(input: { isFree: boolean; isAdmin?: boolean; usedMonth: number; usedDay: number; usedMinute: number }): TrendsQuota {
  if (input.isAdmin) return { allowed: true, remaining: -1 };
  const remaining = input.isFree ? Math.max(0, TRENDS_LIMITS.freePerMonth - input.usedMonth) : -1;
  if (input.usedMinute >= TRENDS_LIMITS.perMinute) return { allowed: false, reason: "burst", remaining };
  if (input.isFree && input.usedMonth >= TRENDS_LIMITS.freePerMonth) return { allowed: false, reason: "free_limit", remaining: 0 };
  // Travão por dia em todos os planos (conta também as pesquisas falhadas).
  if (input.usedDay >= TRENDS_LIMITS.paidPerDay) return { allowed: false, reason: "daily", remaining };
  return { allowed: true, remaining: input.isFree ? remaining - 1 : -1 };
}
