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
  trialDays?: number;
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
  marketing: { subtitle: string; bullets: string[]; highlight?: boolean; en: { subtitle: string; bullets: string[] }; es: { subtitle: string; bullets: string[] } };
}

export const PLANS: Record<PlanKey, PlanDefinition> = {
  trial: {
    key: "trial", label: "Experimental", priceEur: 0,
    monthlyResponses: 10, maxPlatforms: 1, maxEstablishments: 1, users: 1, trialDays: 7,
    monthlySocialGenerations: 5, socialCarousel: false, socialVideosPerMonth: 0,
    features: { hasAnalytics: false, hasAdvancedAnalytics: false, hasAgentTraining: false, hasAutoResponse: false, hasClientManagement: false, hasWhiteLabel: false },
    marketing: {
      subtitle: "7 dias, sem cartão", bullets: ["7 dias de teste", "10 respostas IA", "5 gerações para redes sociais", "Livro de Reclamações", "Sem cartão de crédito"],
      en: { subtitle: "7 days, no card", bullets: ["7-day trial", "10 AI replies", "5 social media generations", "Complaints Book", "No credit card"] },
      es: { subtitle: "7 días, sin tarjeta", bullets: ["7 días de prueba", "10 respuestas IA", "5 generaciones para redes sociales", "Libro de Reclamaciones", "Sin tarjeta de crédito"] },
    },
  },
  starter: {
    key: "starter", label: "Essencial", priceEur: 19.99,
    monthlyResponses: 50, maxPlatforms: 2, maxEstablishments: 1, users: 1,
    monthlySocialGenerations: 20, socialCarousel: false, socialVideosPerMonth: 0,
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
    monthlySocialGenerations: 60, socialCarousel: true, socialVideosPerMonth: 4,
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
    monthlySocialGenerations: 200, socialCarousel: true, socialVideosPerMonth: 15,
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
