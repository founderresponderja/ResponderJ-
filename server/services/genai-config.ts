// Escolha do serviço do Gemini (sem dependências; testado em tests/genai-config.test.ts).
//
// Só a Gemini Enterprise Agent Platform (ex-Vertex AI), com faturação pós-paga da conta Google
// Cloud. O AI Studio (chave pré-paga) foi retirado a 10/12/2026: pré-pago fora de questão.
// Credenciais, por esta ordem:
//   a) GOOGLE_CLOUD_PROJECT + GOOGLE_SERVICE_ACCOUNT_JSON (o JSON da conta de serviço, em texto ou
//      em base64) e, opcionalmente, GOOGLE_CLOUD_LOCATION (por omissão europe-west3, Frankfurt); ou
//   b) AGENT_PLATFORM_API_KEY — chave da Agent Platform (fica presa a us-central1).
// GEMINI_PROVIDER deixou de ser preciso (se existir na Vercel, é ignorado).
export type GenAIProvider = "agent-platform";

// Frankfurt (UE). O Gemini 3.5 Flash existe em europe-west3; europe-west2 é Londres (fora da UE).
export const DEFAULT_LOCATION = "europe-west3";
// Os modelos Gemini 2.5 foram retirados da Agent Platform a 20/10/2026.
export const DEFAULT_MODEL = "gemini-3.5-flash";

/** Modelo a usar. Um nome Gemini 1.x/2.x (já retirados da Agent Platform) passa ao modelo atual. */
export function resolveModel(requested: string | undefined, fallback = DEFAULT_MODEL): string {
  const name = String(requested || "").trim() || fallback;
  return /^gemini-(1\.|2\.)/.test(name) ? DEFAULT_MODEL : name;
}

/** Os modelos Gemini 3 "pensam" antes de responder; nível baixo para respostas curtas e rápidas. */
export function thinkingConfigFor(model: string): Record<string, any> {
  return /^gemini-3/.test(model) ? { thinkingConfig: { thinkingLevel: "LOW" } } : {};
}

export interface GenAIConfig {
  provider: GenAIProvider;
  configured: boolean;
  /** Opções para new GoogleGenAI(...). Vazio quando não está configurado. */
  options: Record<string, any>;
  /** Descrição curta para registos e para o backoffice (nunca inclui segredos). */
  description: string;
}

export function parseServiceAccount(raw: string | undefined): Record<string, any> | null {
  const text = String(raw || "").trim();
  if (!text) return null;
  const candidates = [text];
  if (!text.startsWith("{")) {
    try { candidates.push(Buffer.from(text, "base64").toString("utf8")); } catch { /* ignora */ }
  }
  for (const c of candidates) {
    try {
      const parsed = JSON.parse(c);
      if (parsed && parsed.client_email && parsed.private_key) return parsed;
    } catch { /* tenta o seguinte */ }
  }
  return null;
}

export function resolveGenAIConfig(env: Record<string, string | undefined> = process.env): GenAIConfig {
  // A conta de serviço vem primeiro: é a única forma de escolher a região. A chave (API key)
  // fica presa a us-central1, onde os modelos Gemini 3 não existem (18/11/2026).
  const project = String(env.GOOGLE_CLOUD_PROJECT || "").trim();
  const location = String(env.GOOGLE_CLOUD_LOCATION || DEFAULT_LOCATION).trim();
  const credentials = parseServiceAccount(env.GOOGLE_SERVICE_ACCOUNT_JSON);
  if (project && credentials) {
    return {
      provider: "agent-platform",
      configured: true,
      options: {
        vertexai: true,
        project,
        location,
        googleAuthOptions: { credentials, scopes: ["https://www.googleapis.com/auth/cloud-platform"] },
      },
      description: `Agent Platform (conta de serviço, ${project}, ${location})`,
    };
  }
  const apiKey = String(env.AGENT_PLATFORM_API_KEY || "").trim();
  if (apiKey) {
    return { provider: "agent-platform", configured: true, options: { vertexai: true, apiKey }, description: "Agent Platform (chave)" };
  }
  return { provider: "agent-platform", configured: false, options: {}, description: "IA não configurada (Agent Platform sem credenciais)" };
}
