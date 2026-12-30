/**
 * RJ-2.1 — Fonte única dos planos do Responder Já.
 *
 * Tudo o que depende de um plano (preço, respostas por mês, plataformas, estabelecimentos,
 * utilizadores, funcionalidades, página de preços, créditos atribuídos pelo Stripe) lê daqui.
 * Para mudar um plano, muda-se só este ficheiro.
 *
 * Valores = os da página de preços (o que o cliente compra). -1 = sem limite.
 */
export type PlanKey = "trial" | "starter" | "pro" | "agency";

export interface PlanDefinition {
  key: PlanKey;
  label: string;
  priceEur: number;           // por mês
  monthlyResponses: number;   // respostas de IA por mês (créditos)
  maxPlatforms: number;       // plataformas ligadas por estabelecimento
  maxEstablishments: number;  // estabelecimentos / clientes geridos
  users: number;
  /** Módulo Social: gerações por mês (textos para as 5 redes ou 1 imagem = 1 geração). */
  monthlySocialGenerations: number;
  /** Carrossel do Instagram no Social (decisão do Luís a 08/12/2026: só Profissional e Agência). */
  socialCarousel: boolean;
  /** Vídeos com IA (Veo) por mês; 0 = sem vídeo (decisão do Luís a 09/12/2026: Profissional 4, Agência 15). */
  socialVideosPerMonth: number;
  /** RJ-13.7 (decisão de 21/12/2026): Livro de Reclamações só a partir do Essencial. */
  complaints: boolean;
  stripePriceEnv?: string[];  // variáveis da Vercel com o price ID do Stripe
  features: {
    hasAnalytics: boolean;
    hasAdvancedAnalytics: boolean;
    hasAgentTraining: boolean;
    hasAutoResponse: boolean;
    hasClientManagement: boolean;
    hasWhiteLabel: boolean;
  };
  /** Textos da página «Planos»: PT (também usado pelo servidor) e as traduções EN/ES (maqueta aprovada a 14/12/2026). */
  marketing: { subtitle: string; bullets: string[]; highlight?: boolean; badge?: string; excluded?: string[];
    en: { subtitle: string; bullets: string[]; badge?: string; excluded?: string[] }; es: { subtitle: string; bullets: string[]; badge?: string; excluded?: string[] } };
}

export const PLANS: Record<PlanKey, PlanDefinition> = {
  trial: {
    // RJ-13.7 (decisão do Luís a 21/12/2026): gratuito para sempre, 15 respostas IA por mês, sem
    // redes sociais nem Livro de Reclamações. A chave continua «trial» (contas e Stripe já a usam).
    key: "trial", label: "Gratuito", priceEur: 0,
    monthlyResponses: 15, maxPlatforms: 1, maxEstablishments: 1, users: 1, complaints: false,
    monthlySocialGenerations: 0, socialCarousel: false, socialVideosPerMonth: 0,
    features: { hasAnalytics: false, hasAdvancedAnalytics: false, hasAgentTraining: false, hasAutoResponse: false, hasClientManagement: false, hasWhiteLabel: false },
    marketing: {
      subtitle: "Sem cartão, sem fim", bullets: ["15 respostas IA/mês", "1 estabelecimento ligado ao Google", "1 utilizador", "Sem cartão de crédito"],
      badge: "Para sempre", excluded: ["Livro de Reclamações", "Redes sociais"],
      en: { subtitle: "No card, no end date", bullets: ["15 AI replies/month", "1 business linked to Google", "1 user", "No credit card"], badge: "Forever", excluded: ["Complaints Book", "Social media"] },
      es: { subtitle: "Sin tarjeta, sin fin", bullets: ["15 respuestas IA/mes", "1 establecimiento vinculado a Google", "1 usuario", "Sin tarjeta de crédito"], badge: "Para siempre", excluded: ["Libro de Reclamaciones", "Redes sociales"] },
    },
  },
  starter: {
    key: "starter", label: "Essencial", priceEur: 19.99,
    monthlyResponses: 50, maxPlatforms: 2, maxEstablishments: 1, users: 1,
    monthlySocialGenerations: 20, socialCarousel: false, socialVideosPerMonth: 0, complaints: true,
    stripePriceEnv: ["STRIPE_PRICE_ID_STARTER", "STRIPE_STARTER_PRICE_ID"],
    features: { hasAnalytics: true, hasAdvancedAnalytics: false, hasAgentTraining: false, hasAutoResponse: false, hasClientManagement: false, hasWhiteLabel: false },
    marketing: {
      subtitle: "50 respostas IA, 1 utilizador", bullets: ["50 respostas IA/mês", "20 gerações para redes sociais/mês", "Livro de Reclamações", "1 estabelecimento ligado ao Google", "1 utilizador"], highlight: true,
      en: { subtitle: "50 AI replies, 1 user", bullets: ["50 AI replies/month", "20 social media generations/month", "Complaints Book", "1 business linked to Google", "1 user"] },
      es: { subtitle: "50 respuestas IA, 1 usuario", bullets: ["50 respuestas IA/mes", "20 generaciones para redes sociales/mes", "Libro de Reclamaciones", "1 establecimiento vinculado a Google", "1 usuario"] },
    },
  },
  pro: {
    key: "pro", label: "Profissional", priceEur: 49.99,
    monthlyResponses: 150, maxPlatforms: 5, maxEstablishments: 1, users: 1,
    monthlySocialGenerations: 60, socialCarousel: true, socialVideosPerMonth: 4, complaints: true,
    stripePriceEnv: ["STRIPE_PRICE_ID_PRO", "STRIPE_PRO_PRICE_ID"],
    features: { hasAnalytics: true, hasAdvancedAnalytics: true, hasAgentTraining: true, hasAutoResponse: true, hasClientManagement: false, hasWhiteLabel: false },
    marketing: {
      subtitle: "150 respostas IA, suporte prioritário", bullets: ["150 respostas IA/mês", "60 gerações para redes sociais/mês", "Carrossel do Instagram", "4 vídeos com IA/mês (cerca de 15 s)", "Livro de Reclamações", "1 estabelecimento ligado ao Google", "1 utilizador", "Suporte prioritário"],
      en: { subtitle: "150 AI replies, priority support", bullets: ["150 AI replies/month", "60 social media generations/month", "Instagram carousel", "4 AI videos/month (about 15 s)", "Complaints Book", "1 business linked to Google", "1 user", "Priority support"] },
      es: { subtitle: "150 respuestas IA, soporte prioritario", bullets: ["150 respuestas IA/mes", "60 generaciones para redes sociales/mes", "Carrusel de Instagram", "4 vídeos con IA/mes (unos 15 s)", "Libro de Reclamaciones", "1 establecimiento vinculado a Google", "1 usuario", "Soporte prioritario"] },
    },
  },
  agency: {
    key: "agency", label: "Agência", priceEur: 149.99,
    monthlyResponses: 500, maxPlatforms: -1, maxEstablishments: 5, users: 5,
    monthlySocialGenerations: 200, socialCarousel: true, socialVideosPerMonth: 15, complaints: true,
    stripePriceEnv: ["STRIPE_PRICE_ID_AGENCY", "STRIPE_AGENCY_PRICE_ID"],
    features: { hasAnalytics: true, hasAdvancedAnalytics: true, hasAgentTraining: true, hasAutoResponse: true, hasClientManagement: true, hasWhiteLabel: true },
    marketing: {
      subtitle: "500 respostas IA, 5 utilizadores", bullets: ["500 respostas IA/mês", "200 gerações para redes sociais/mês", "Carrossel do Instagram", "15 vídeos com IA/mês (cerca de 15 s)", "Livro de Reclamações", "Até 5 clientes geridos", "5 utilizadores", "Suporte prioritário"],
      en: { subtitle: "500 AI replies, 5 users", bullets: ["500 AI replies/month", "200 social media generations/month", "Instagram carousel", "15 AI videos/month (about 15 s)", "Complaints Book", "Up to 5 managed clients", "5 users", "Priority support"] },
      es: { subtitle: "500 respuestas IA, 5 usuarios", bullets: ["500 respuestas IA/mes", "200 generaciones para redes sociales/mes", "Carrusel de Instagram", "15 vídeos con IA/mes (unos 15 s)", "Libro de Reclamaciones", "Hasta 5 clientes gestionados", "5 usuarios", "Soporte prioritario"] },
    },
  },
};

export const PLAN_KEYS = Object.keys(PLANS) as PlanKey[];

export function normalizePlan(plan?: string | null): PlanKey {
  const value = String(plan || "").toLowerCase();
  if (value === "regular") return "starter";
  if (value === "free") return "trial";
  return (PLAN_KEYS as string[]).includes(value) ? (value as PlanKey) : "trial";
}

export const isUnlimited = (n: number) => n === -1;
/** «19,99 €» (vírgula decimal e € no fim, como se escreve em Portugal). */
export const formatEur = (n: number) => `${n.toFixed(2).replace(".", ",")} €`;
/**
 * Regime de IVA isento (art. 53.º do CIVA), decisão do Luís a 03/12/2026: o preço mostrado é o
 * preço final, sem IVA a acrescentar. Quando o regime mudar, alterar só aqui.
 */
export const VAT_NOTE = {
  pt: "IVA não aplicável (art. 53.º do CIVA)",
  en: "VAT not applicable (art. 53 of the Portuguese VAT Code)",
  es: "IVA no aplicable (art. 53.º del CIVA portugués)",
} as const;
/** Preço do plano para mostrar: «19,99 €/mês · IVA não aplicável (art. 53.º do CIVA)». */
export const formatPriceEur = (n: number, lang: "pt" | "en" | "es" = "pt") => {
  if (n === 0) return lang === "en" ? "Free" : lang === "es" ? "Gratis" : "Grátis";
  const month = lang === "en" ? "month" : lang === "es" ? "mes" : "mês";
  return `${formatEur(n)}/${month} · ${VAT_NOTE[lang]}`;
};

/** Lista do plano na língua da app (PT também serve ao servidor e ao Stripe). */
export const planBullets = (key: PlanKey, lang: string): string[] => {
  const m = PLANS[key].marketing;
  return lang === "en" ? m.en.bullets : lang === "es" ? m.es.bullets : m.bullets;
};

/** O plano dá acesso ao Livro de Reclamações? (RJ-13.7: só a partir do Essencial.) */
export const hasComplaints = (plan: unknown) => PLANS[normalizePlan(typeof plan === "string" ? plan : null)].complaints;

/** Data de renovação mensal das respostas do plano Gratuito (mesmo dia do mês seguinte). */
export function nextMonthlyRenewal(from: Date): Date {
  const d = new Date(from.getTime());
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + 1);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last)); // 31/01 → 28/02 (ou 29)
  return d;
}

/** Textos que se podem gerar (e refazer) num mês por cada resposta incluída: gerar não gasta créditos, mas tem um máximo (30/12/2026). */
export const TEXTS_PER_RESPONSE = 3;

/** Início do mês de respostas em que `now` está: o mesmo dia do início do período, também nos planos anuais. */
export function monthlyCycleStart(start: Date | string | null | undefined, now = new Date()): Date {
  const first = start ? new Date(start) : null;
  if (!first || Number.isNaN(first.getTime()) || first > now) return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const plus = (months: number) => {
    const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + months + 1, 0)).getUTCDate();
    const d = new Date(first.getTime());
    d.setUTCFullYear(first.getUTCFullYear(), first.getUTCMonth() + months, Math.min(first.getUTCDate(), last));
    return d;
  };
  const months = (now.getUTCFullYear() - first.getUTCFullYear()) * 12 + now.getUTCMonth() - first.getUTCMonth();
  const cycle = plus(months);
  return cycle > now ? plus(months - 1) : cycle;
}

/**
 * Renovação do plano Gratuito (agendamento diário). Devolve as mudanças a gravar, ou null.
 * - Gratuito com o mês acabado (ou sem data, contas antigas do teste de 7 dias): 15 respostas novas.
 * - Plano pago sem subscrição do Stripe e com o período acabado (dado no backoffice, ou cancelado):
 *   passa ao Gratuito, em vez de ficar sem plano.
 * Administradores e contas com subscrição ativa ficam como estão.
 */
export function freePlanRenewal(
  u: { subscriptionPlan?: string | null; stripeSubscriptionId?: string | null; currentPeriodEnd?: Date | string | null; isAdmin?: boolean | null; isSuperAdmin?: boolean | null },
  now = new Date(),
): { subscriptionPlan: "trial"; selectedPlan: "trial"; credits: number; creditsUsedThisPeriod: number; currentPeriodStart: Date; currentPeriodEnd: Date } | null {
  if (u.isAdmin || u.isSuperAdmin || u.stripeSubscriptionId) return null;
  const end = u.currentPeriodEnd ? new Date(u.currentPeriodEnd).getTime() : NaN;
  if (Number.isFinite(end) && end > now.getTime()) return null; // ainda dentro do mês (ou do período pago)
  return {
    subscriptionPlan: "trial", selectedPlan: "trial",
    credits: PLANS.trial.monthlyResponses, creditsUsedThisPeriod: 0,
    currentPeriodStart: now, currentPeriodEnd: nextMonthlyRenewal(now),
  };
}
