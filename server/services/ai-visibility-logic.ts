// RJ-16.4 «Visibilidade na IA»: regras sem base de dados nem IA, para poderem ser testadas.
// Decisão do Luís (30/11/2026): só Gemini (conta Google pós-paga). ChatGPT fica de fora.

type Result<T> = { ok: true; value: T } | { ok: false; error: string };

export const MAX_QUESTIONS = 3;
export const QUESTION_MAX = 120;
export const CITY_MAX = 60;

export type VisibilityResult = { question: string; appears: boolean; position: number | null; excerpt: string };

const TYPE_WORDS: Record<string, { pt: string; en: string; es: string }> = {
  restaurant: { pt: "restaurante", en: "restaurant", es: "restaurante" },
  hotel: { pt: "alojamento", en: "place to stay", es: "alojamiento" },
  retail: { pt: "loja", en: "shop", es: "tienda" },
  service: { pt: "serviço", en: "service", es: "servicio" },
  health: { pt: "clínica", en: "clinic", es: "clínica" },
  beauty: { pt: "cabeleireiro ou estética", en: "beauty salon", es: "salón de belleza" },
  "real-estate": { pt: "imobiliária", en: "real estate agency", es: "inmobiliaria" },
};

/** Perguntas sugeridas a partir do tipo de negócio e da cidade (editáveis pelo cliente). */
export function suggestedQuestions(type: string | null | undefined, city: string | null | undefined, lang: "pt" | "en" | "es" = "pt"): string[] {
  const c = String(city || "").trim();
  if (!c) return [];
  const w = (TYPE_WORDS[String(type || "")] || { pt: "negócio", en: "business", es: "negocio" })[lang];
  if (lang === "en") return [`best ${w} in ${c}`, `${w} recommendations in ${c}`, `where to go in ${c} this weekend`];
  if (lang === "es") return [`mejor ${w} en ${c}`, `${w} recomendado en ${c}`, `dónde ir en ${c} este fin de semana`];
  return [`melhor ${w} em ${c}`, `${w} recomendado em ${c}`, `onde ir em ${c} ao fim de semana`];
}

export function validateSettings(body: any): Result<{ city: string; questions: string[] }> {
  const city = String(body?.city ?? "").replace(/\s+/g, " ").trim();
  if (city.length > CITY_MAX) return { ok: false, error: `A cidade tem mais de ${CITY_MAX} caracteres.` };
  const raw: unknown[] = Array.isArray(body?.questions) ? body.questions : [];
  const questions = [...new Set(raw.map((q) => String(q ?? "").replace(/\s+/g, " ").trim()).filter(Boolean))];
  if (!questions.length) return { ok: false, error: "Escreva pelo menos uma pergunta." };
  if (questions.length > MAX_QUESTIONS) return { ok: false, error: `No máximo ${MAX_QUESTIONS} perguntas.` };
  if (questions.some((q) => q.length > QUESTION_MAX)) return { ok: false, error: `Cada pergunta tem no máximo ${QUESTION_MAX} caracteres.` };
  if (questions.some((q) => q.length < 5)) return { ok: false, error: "Cada pergunta precisa de pelo menos 5 caracteres." };
  return { ok: true, value: { city, questions } };
}

/** A pergunta é feita como um cliente a faria; a resposta vem numerada para se saber a posição. */
export function buildVisibilityPrompt(question: string): string {
  return `A person asks you: "${question.replace(/"/g, "'")}".
Answer as you normally would for this person, using current information from Google Search.
Recommend specific places or businesses by name as a numbered list (1., 2., 3., ...), at most 10, each with one short sentence on why.
Answer in the same language as the question.`;
}

/** Minúsculas, sem acentos nem pontuação, para comparar nomes. */
export function normalizeName(s: string): string {
  return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

// Palavras que muitos negócios têm no nome: sozinhas não chegam para dizer que o negócio aparece.
const GENERIC = new Set(["restaurante", "restaurant", "cafe", "bar", "hotel", "casa", "o", "a", "os", "as", "do", "da", "de", "the", "and", "e", "loja", "clinica"]);

/** O nome aparece no texto? Exige o nome completo, ou as palavras distintivas todas (ex.: «O Pátio» -> «patio»). */
export function mentions(text: string, businessName: string): boolean {
  const t = ` ${normalizeName(text)} `;
  const full = normalizeName(businessName);
  if (!full) return false;
  if (t.includes(` ${full} `)) return true;
  const words = full.split(" ").filter((w) => w.length >= 3 && !GENERIC.has(w));
  return words.length > 0 && words.every((w) => t.includes(` ${w} `));
}

/** Procura o negócio na resposta: aparece? em que lugar da lista? com que frase? */
export function findMention(answer: string, businessName: string): Omit<VisibilityResult, "question"> {
  const text = String(answer || "");
  const items = text.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  let n = 0;
  for (const line of items) {
    const numbered = /^(\d{1,2})[.)]\s+/.exec(line) || /^[-*•]\s+/.exec(line);
    if (numbered) n += 1;
    if (mentions(line, businessName)) {
      const position = numbered ? (/^\d/.test(line) ? Number(/^(\d{1,2})/.exec(line)![1]) : n) : null;
      return { appears: true, position, excerpt: excerptOf(line) };
    }
  }
  return { appears: mentions(text, businessName), position: null, excerpt: mentions(text, businessName) ? excerptOf(text) : "" };
}

function excerptOf(s: string, max = 160): string {
  const clean = s.replace(/^(\d{1,2}[.)]|[-*•])\s+/, "").replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
  return clean.length <= max ? clean : `${clean.slice(0, max - 1).replace(/\s+\S*$/, "")}…`;
}

export const countAppears = (r: VisibilityResult[] | null | undefined) => (r || []).filter((x) => x.appears).length;

/** 1.º dia do mês (UTC) em formato AAAA-MM-DD. */
export const periodOf = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString().slice(0, 10);

/** O próximo teste automático: 1.º dia do mês seguinte (a tarefa diária corre às 03:00 UTC). */
export const nextRunDate = (now: Date) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString().slice(0, 10);

/** Negócios com perguntas e ainda sem teste no mês $1 (AAAA-MM-01). Testado em tests/ai-visibility.test.ts (PGlite). */
export const DUE_TESTS_SQL = `SELECT e.id, e.name, s.questions, COALESCE(u.subscription_plan, u.selected_plan) AS plan
       FROM ai_visibility_settings s
       JOIN establishments e ON e.id = s.establishment_id
       JOIN users u ON u.id = e.user_id
      WHERE jsonb_array_length(s.questions) > 0
        AND NOT EXISTS (SELECT 1 FROM ai_visibility_runs r WHERE r.establishment_id = e.id AND r.period = $1)
      ORDER BY e.id LIMIT 50`;
