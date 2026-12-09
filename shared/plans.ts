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
  marketing: { subtitle: string; bullets: string[]; highlight?: boolean };
}

export const PLANS: Record<PlanKey, PlanDefinition> = {
  trial: {
    key: "trial", label: "Experimental", priceEur: 0,
    monthlyResponses: 10, maxPlatforms: 1, maxEstablishments: 1, users: 1, trialDays: 7,
    monthlySocialGenerations: 5, socialCarousel: false, socialVideosPerMonth: 0,
    features: { hasAnalytics: false, hasAdvancedAnalytics: false, hasAgentTraining: false, hasAutoResponse: false, hasClientManagement: false, hasWhiteLabel: false },
    marketing: { subtitle: "7 dias, sem cartão", bullets: ["7 dias de teste", "10 respostas IA", "5 gerações para redes sociais", "Livro de Reclamações", "Sem cartão de crédito"] },
  },
  starter: {
    key: "starter", label: "Essencial", priceEur: 19.99,
    monthlyResponses: 50, maxPlatforms: 2, maxEstablishments: 1, users: 1,
    monthlySocialGenerations: 20, socialCarousel: false, socialVideosPerMonth: 0,
    stripePriceEnv: ["STRIPE_PRICE_ID_STARTER", "STRIPE_STARTER_PRICE_ID"],
    features: { hasAnalytics: true, hasAdvancedAnalytics: false, hasAgentTraining: false, hasAutoResponse: false, hasClientManagement: false, hasWhiteLabel: false },
    marketing: { subtitle: "50 respostas IA, 1 utilizador", bullets: ["50 respostas IA/mês", "20 gerações para redes sociais/mês", "Livro de Reclamações", "1 estabelecimento ligado ao Google", "1 utilizador"], highlight: true },
  },
  pro: {
    key: "pro", label: "Profissional", priceEur: 49.99,
    monthlyResponses: 150, maxPlatforms: 5, maxEstablishments: 1, users: 1,
    monthlySocialGenerations: 60, socialCarousel: true, socialVideosPerMonth: 4,
    stripePriceEnv: ["STRIPE_PRICE_ID_PRO", "STRIPE_PRO_PRICE_ID"],
    features: { hasAnalytics: true, hasAdvancedAnalytics: true, hasAgentTraining: true, hasAutoResponse: true, hasClientManagement: false, hasWhiteLabel: false },
    marketing: { subtitle: "150 respostas IA, suporte prioritário", bullets: ["150 respostas IA/mês", "60 gerações para redes sociais/mês", "Carrossel do Instagram", "Livro de Reclamações", "1 estabelecimento ligado ao Google", "1 utilizador", "Suporte prioritário"] },
  },
  agency: {
    key: "agency", label: "Agência", priceEur: 149.99,
    monthlyResponses: 500, maxPlatforms: -1, maxEstablishments: 5, users: 5,
    monthlySocialGenerations: 200, socialCarousel: true, socialVideosPerMonth: 15,
    stripePriceEnv: ["STRIPE_PRICE_ID_AGENCY", "STRIPE_AGENCY_PRICE_ID"],
    features: { hasAnalytics: true, hasAdvancedAnalytics: true, hasAgentTraining: true, hasAutoResponse: true, hasClientManagement: true, hasWhiteLabel: true },
    marketing: { subtitle: "500 respostas IA, 5 utilizadores", bullets: ["500 respostas IA/mês", "200 gerações para redes sociais/mês", "Carrossel do Instagram", "Livro de Reclamações", "Até 5 clientes geridos", "5 utilizadores", "Suporte prioritário"] },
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
export const formatPriceEur = (n: number) => (n === 0 ? "Grátis" : `${formatEur(n)}/mês · ${VAT_NOTE.pt}`);
