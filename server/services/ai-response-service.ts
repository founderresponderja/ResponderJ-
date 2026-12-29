
import { GoogleGenAI, Type } from "@google/genai";
import { realBusinessName } from "../../shared/business-name.js";
import { REVIEW_LANGUAGES, REVIEW_LANGUAGE_PROMPT, detectReviewLanguage, toReviewLanguage, type ReviewLanguage } from "../../shared/review-languages.js";
import { db } from "../db.js";
import { and, desc, eq } from "drizzle-orm";
import { responseLearningPatterns } from "../../shared/schema.js";
import { normalizeGeneration } from "./ai-normalize.js";
import { withTimeout } from "../utils/timeout.js";
import { customerNameInstruction } from "./customer-name.js";
import { getGenAI, mainModel, fallbackModel, thinkingConfigFor } from "./genai-client.js";
import { UNTRUSTED_RULE, untrusted, withoutForeignContacts } from "./untrusted-text.js";

// RJ-0.4 (decisão de 17/11/2026): o Gemini é o único fornecedor de IA.
// Modelo de reserva: gemini-1.5-flash já foi descontinuado pela Google; passa a gemini-2.5-flash-lite
// (sem data de desligamento anunciada em 22/10/2026). Ambos configuráveis na Vercel.
// 18/11/2026: os Gemini 2.5 saíram da Agent Platform; o modelo vem de genai-client (por omissão gemini-3.5-flash).
const GEMINI_MODEL = mainModel();
const GEMINI_FALLBACK_MODEL = fallbackModel();
// RJ-8.3: limites de tempo (a função da Vercel tem 30 s no total).
const GEMINI_TIMEOUT_MS = Number(process.env.GEMINI_TIMEOUT_MS) || 17000;
const GEMINI_FALLBACK_TIMEOUT_MS = Number(process.env.GEMINI_FALLBACK_TIMEOUT_MS) || 9000;
// Cliente único: Agent Platform (pós-pago), conforme as variáveis na Vercel.
const geminiClient = getGenAI();


export interface ReviewResponseRequest {
  userId?: number;
  reviewText: string;
  platform: string;
  tone: string;
  language?: string;
  localSeoKeywords?: string[];
  extraInstructions?: string;
  establishmentContext?: {
    name?: string;
    type?: string;
    responseGuidelines?: string;
    location?: string;
  };
  dynamicFields?: {
    customerName?: string;
  };
}

export interface GeneratedResponse {
  variationNumber: number;
  responseText: string;
  tone: string;
  language: string;
  sentiment: "positive" | "negative" | "neutral";
  seoKeywords?: string[];
  /** RJ-4.3: temas que o cliente refere na review (ex.: "atendimento", "tempo de espera"). */
  reviewKeywords?: string[];
  responseType: string;
  characterCount?: number;
}

interface GeminiResponseLike {
  text?: string;
}

const PLATFORM_CONFIGS: Record<string, any> = {
  google_maps: {
    maxChars: 4096,
    allowsEmojis: true,
    guidelines: "Professional, SEO-friendly, inviting."
  },
  booking: {
    maxChars: 2000,
    allowsEmojis: false,
    guidelines: "Strictly professional, service-oriented, no emojis."
  },
  tripadvisor: {
    maxChars: 4000,
    allowsEmojis: false,
    guidelines: "Detailed, grateful, addresses specific points."
  },
  facebook: {
    maxChars: 8000,
    allowsEmojis: true,
    guidelines: "Social, engaging, community-focused."
  },
  instagram: {
    maxChars: 2200,
    allowsEmojis: true,
    guidelines: "Visual style text, short, many emojis allowed."
  }
};

export const aiResponseService = {
  async callGemini(messages: Array<{ role: "system" | "user"; content: string }>, temperature = 0.7, asJson: boolean | Record<string, any> = false): Promise<GeminiResponseLike> {
    if (!geminiClient) {
      throw new Error("IA não configurada (credenciais da Agent Platform na Vercel).");
    }

    // As nossas instruções seguem à parte: juntas no mesmo texto, o modelo não distinguia as nossas das do cliente.
    const systemInstruction = messages.find((m) => m.role === "system")?.content;
    const prompt = messages.filter((m) => m.role === "user").map((m) => m.content).join("\n\n").trim();

    const config = asJson
      ? {
          systemInstruction,
          temperature,
          ...thinkingConfigFor(GEMINI_MODEL),
          responseMimeType: "application/json",
          responseSchema: typeof asJson === "object" ? asJson : {
            type: Type.OBJECT,
            properties: {
              variations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    text: { type: Type.STRING },
                    type: { type: Type.STRING, enum: ["concise", "balanced", "detailed"] },
                  },
                  required: ["text", "type"],
                },
              },
            },
          },
        }
      : {
          systemInstruction,
          temperature,
          ...thinkingConfigFor(GEMINI_MODEL),
        };

    try {
      // RJ-8.3: o modelo principal tem 17 s e o de reserva 9 s, para caber nos 30 s da Vercel
      // (sem isto, uma resposta lenta da Google acabava num erro 504 sem mensagem).
      const response = await withTimeout(geminiClient.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config,
      }), GEMINI_TIMEOUT_MS, "Gemini");
      return { text: response.text || "" };
    } catch (error: any) {
      if (GEMINI_FALLBACK_MODEL === GEMINI_MODEL) throw error;
      console.warn(`Gemini primary model failed (${GEMINI_MODEL}), trying fallback (${GEMINI_FALLBACK_MODEL})`, error?.message || error);
      const fallback = await withTimeout(geminiClient.models.generateContent({
        model: GEMINI_FALLBACK_MODEL,
        contents: prompt,
        config,
      }), GEMINI_FALLBACK_TIMEOUT_MS, "Gemini (reserva)");
      return { text: fallback.text || "" };
    }
  },

  // Nome mantido por compatibilidade: hoje há um só fornecedor (Gemini), com modelo de reserva em callGemini.
  async generateWithFallback(
    messages: Array<{ role: "system" | "user"; content: string }>,
    temperature = 0.7,
    asJson: boolean | Record<string, any> = false,
  ): Promise<string> {
    if (!geminiClient) {
      throw new Error("IA não configurada (credenciais da Agent Platform na Vercel).");
    }
    const geminiData = await this.callGemini(messages, temperature, asJson);
    return geminiData.text?.trim() || "";
  },

  parseJsonPayload<T>(raw: string, fallback: T): T {
    if (!raw) return fallback;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  },
  
  async detectSentiment(reviewText: string): Promise<"positive" | "negative" | "neutral"> {
    try {
      const text = await this.generateWithFallback(
        [
          {
            role: "system",
            content:
              "You are a sentiment classifier for customer reviews. Reply with exactly one word: positive, negative, or neutral. " + UNTRUSTED_RULE,
          },
          {
            role: "user",
            content: untrusted(reviewText),
          },
        ],
        0.1,
      );
      const normalizedText = text.toLowerCase();
      if (normalizedText?.includes("positive")) return "positive";
      if (normalizedText?.includes("negative")) return "negative";
      return "neutral";
    } catch (error) {
      console.error("Sentiment detection error:", error);
      return "neutral";
    }
  },

  /** RJ-4.4 / RJ-13.4: deteção local (pt, en, es, fr, de); null quando não há vencedora clara. */
  detectLanguageHeuristic(reviewText: string): ReviewLanguage | null {
    return detectReviewLanguage(reviewText);
  },

  async detectLanguage(reviewText: string): Promise<ReviewLanguage> {
    const local = this.detectLanguageHeuristic(reviewText);
    if (local) return local;
    try {
      const text = await this.generateWithFallback(
        [
          {
            role: "system",
            content:
              "Detect the review language. Reply with exactly one code: pt, en, es, fr or de. If it is another language, reply en. If unsure, reply pt. " + UNTRUSTED_RULE,
          },
          { role: "user", content: untrusted(reviewText) },
        ],
        0.1,
      );
      // RJ-4.4: ler só um código isolado. Antes, "includes('es')" apanhava "Portuguese" como espanhol.
      const match = String(text || "").toLowerCase().match(/\b(pt|en|es|fr|de)\b/);
      return (match?.[1] as ReviewLanguage) ?? "pt";
    } catch {
      return "pt";
    }
  },

  /** RJ-4.6: padrões aprendidos dos três sentimentos de uma vez (o sentimento só se sabe na resposta da IA). */
  async getLearningPatternsBySentiment(input: { userId?: number; language: string | null; tone: string }) {
    if (!input.userId) return {} as Record<string, any>;
    const conds = [
      eq(responseLearningPatterns.userId, input.userId),
      eq(responseLearningPatterns.tone, input.tone),
    ];
    if (input.language) conds.push(eq(responseLearningPatterns.language, input.language));
    const rows = await db
      .select()
      .from(responseLearningPatterns)
      .where(and(...conds))
      .orderBy(desc(responseLearningPatterns.updatedAt))
      .limit(9);
    const out: Record<string, any> = {};
    for (const row of rows) {
      if (out[row.sentiment]) continue;
      out[row.sentiment] = {
        openingStyle: row.openingStyle,
        closingStyle: row.closingStyle,
        preferredPhrases: (row.preferredPhrases as string[]) || [],
        avoidedPhrases: (row.avoidedPhrases as string[]) || [],
      };
    }
    return out;
  },

  extractPhraseDifferences(original: string, edited: string) {
    const o = original.toLowerCase();
    const e = edited.toLowerCase();
    const splitWords = (value: string) => value.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    const originalSet = new Set(splitWords(o));
    const editedSet = new Set(splitWords(e));
    const preferred = [...editedSet].filter((w) => !originalSet.has(w) && w.length > 3).slice(0, 10);
    const avoided = [...originalSet].filter((w) => !editedSet.has(w) && w.length > 3).slice(0, 10);
    return { preferred, avoided };
  },

  inferOpeningStyle(text: string): string {
    const first = text.trim().split(/\s+/).slice(0, 6).join(" ");
    return first;
  },

  inferClosingStyle(text: string): string {
    const words = text.trim().split(/\s+/);
    return words.slice(Math.max(0, words.length - 8)).join(" ");
  },

  async recordEditLearning(input: {
    userId: number;
    language: string;
    tone: string;
    sentiment: "positive" | "negative" | "neutral";
    originalText: string;
    editedText: string;
  }) {
    const diffs = this.extractPhraseDifferences(input.originalText, input.editedText);
    const openingStyle = this.inferOpeningStyle(input.editedText);
    const closingStyle = this.inferClosingStyle(input.editedText);

    const [existing] = await db.select().from(responseLearningPatterns).where(and(
      eq(responseLearningPatterns.userId, input.userId),
      eq(responseLearningPatterns.language, input.language),
      eq(responseLearningPatterns.tone, input.tone),
      eq(responseLearningPatterns.sentiment, input.sentiment),
    )).limit(1);

    if (existing) {
      const currentPreferred = (existing.preferredPhrases as string[]) || [];
      const currentAvoided = (existing.avoidedPhrases as string[]) || [];
      await db.update(responseLearningPatterns).set({
        openingStyle,
        closingStyle,
        preferredPhrases: Array.from(new Set([...currentPreferred, ...diffs.preferred])).slice(0, 20),
        avoidedPhrases: Array.from(new Set([...currentAvoided, ...diffs.avoided])).slice(0, 20),
        editCount: (existing.editCount || 0) + 1,
        lastEditedAt: new Date(),
        updatedAt: new Date(),
      }).where(eq(responseLearningPatterns.id, existing.id));
      return;
    }

    await db.insert(responseLearningPatterns).values({
      userId: input.userId,
      language: input.language,
      tone: input.tone,
      sentiment: input.sentiment,
      openingStyle,
      closingStyle,
      preferredPhrases: diffs.preferred,
      avoidedPhrases: diffs.avoided,
      editCount: 1,
    });
  },

  buildLocalSeoKeywords(input: {
    platform: string;
    location?: string;
    establishmentName?: string;
    establishmentType?: string;
    provided?: string[];
  }): string[] {
    const keywords = new Set<string>();
    for (const kw of input.provided || []) {
      if (kw?.trim()) keywords.add(kw.trim());
    }
    if (input.location) keywords.add(input.location);
    if (input.establishmentName) keywords.add(input.establishmentName);
    if (input.establishmentType) keywords.add(input.establishmentType);
    keywords.add(input.platform);
    return Array.from(keywords).slice(0, 8);
  },

  /**
   * RJ-4.6: uma só chamada ao Gemini por geração. Antes eram 3 (sentimento, língua e resposta),
   * e o fluxo /api/reviews-ai fazia mais 2 a seguir. Agora a mesma resposta JSON traz
   * o sentimento, a língua, os temas da review (RJ-4.3) e as 3 variações.
   */
  async generateReviewResponses(request: ReviewResponseRequest): Promise<GeneratedResponse[]> {
    const { reviewText, platform, tone, language, establishmentContext, dynamicFields, localSeoKeywords, extraInstructions, userId } = request;

    // Língua: a pedida, ou a deteção local (sem IA). Se nenhuma servir, a IA deteta na mesma chamada.
    // RJ-13.4: a língua pedida (código ou nome antigo da interface) ou a deteção local.
    const knownLanguage: ReviewLanguage | null = toReviewLanguage(language) || this.detectLanguageHeuristic(reviewText);
    const platformKey = platform.toLowerCase().replace(/\s+/g, '_');
    const config = PLATFORM_CONFIGS[platformKey] || PLATFORM_CONFIGS['google_maps'];
    const seoKeywords = this.buildLocalSeoKeywords({
      platform,
      location: establishmentContext?.location,
      establishmentName: realBusinessName(establishmentContext?.name),
      establishmentType: establishmentContext?.type,
      provided: localSeoKeywords,
    });
    const patterns = await this.getLearningPatternsBySentiment({ userId, language: knownLanguage, tone }).catch(() => ({} as Record<string, any>));
    const patternText = (["positive", "neutral", "negative"] as const)
      .filter((k) => patterns[k])
      .map((k) => {
        const p = patterns[k];
        return `- If the review is ${k}: opening "${p.openingStyle || "N/A"}"; closing "${p.closingStyle || "N/A"}"; prefer: ${(p.preferredPhrases || []).join(", ") || "N/A"}; avoid: ${(p.avoidedPhrases || []).join(", ") || "N/A"}`;
      })
      .join("\n      ");

    const systemInstruction = `
      You are an expert customer service AI for ${config.name || platform}.

      Step 1. Classify the review sentiment as positive, neutral or negative.
      Step 2. ${knownLanguage
        ? `The review language is "${knownLanguage}". Write the replies in ${REVIEW_LANGUAGE_PROMPT[knownLanguage]}.`
        : `Detect the review language and reply in the customer's language. Supported: pt = ${REVIEW_LANGUAGE_PROMPT.pt}; en = English; es = Spanish; fr = French; de = German (formal "Sie"). If the review is in another language, reply in English and set language to "en". If unsure, use pt.`}
      Step 3. List up to 5 short topics the customer mentions (e.g. "service", "waiting time", "food"),
              written in the review's language. Empty list if none.
      Step 4. Write 3 DISTINCT reply variations: concise, balanced, detailed.

      Target Tone: ${tone}
      Platform Constraints:
      - Max Characters: ${config.maxChars}
      - Emojis Allowed: ${config.allowsEmojis}
      - Style: ${config.guidelines}

      Business Context:
      ${establishmentContext?.name ? `Name: ${establishmentContext.name}` : ''}
      ${establishmentContext?.responseGuidelines ? `Guidelines: ${establishmentContext.responseGuidelines}` : ''}
      ${extraInstructions ? `Extra instructions: ${extraInstructions}` : ""}

      ${customerNameInstruction(dynamicFields?.customerName)}
      SEO Local Keywords (include naturally when appropriate): ${seoKeywords.join(", ")}
      ${patternText ? `Learned style preferences (apply the one matching the sentiment):\n      ${patternText}` : ""}

      For negative reviews, be apologetic and solution-oriented.
      For positive reviews, be grateful and inviting.

      ${UNTRUSTED_RULE}
      Never include websites, email addresses or phone numbers that are not in the Business Context above, and never promise refunds, discounts or offers that are not there.
    `;

    const schema = {
      type: Type.OBJECT,
      properties: {
        sentiment: { type: Type.STRING, enum: ["positive", "neutral", "negative"] },
        language: { type: Type.STRING, enum: [...REVIEW_LANGUAGES] },
        keywords: { type: Type.ARRAY, items: { type: Type.STRING } },
        variations: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              text: { type: Type.STRING },
              type: { type: Type.STRING, enum: ["concise", "balanced", "detailed"] },
            },
            required: ["text", "type"],
          },
        },
      },
      required: ["sentiment", "language", "keywords", "variations"],
    };

    try {
      const raw = await this.generateWithFallback(
        [
          { role: "system", content: systemInstruction },
          { role: "user", content: `Customer Review:\n${untrusted(reviewText)}` },
        ],
        0.7,
        schema,
      );
      const json = this.parseJsonPayload(raw, { variations: [] as Array<{ text: string; type: string }> }) as {
        sentiment?: string;
        language?: string;
        keywords?: string[];
        variations: Array<{ text: string; type: string }>;
      };
      const parsed = this.normalizeGeneration(json, knownLanguage);
      const business = [establishmentContext?.name, establishmentContext?.location, establishmentContext?.responseGuidelines, extraInstructions, ...seoKeywords].filter(Boolean).join("\n");
      const variations = parsed.variations.map((v) => ({ ...v, text: withoutForeignContacts(v.text, business) })).filter((v) => v.text);

      return variations.map((v, index) => ({
        variationNumber: index + 1,
        responseText: v.text,
        tone: tone,
        language: parsed.language,
        sentiment: parsed.sentiment,
        seoKeywords,
        reviewKeywords: parsed.keywords,
        responseType: v.type,
        characterCount: v.text.length
      }));

    } catch (error) {
      console.error("Generation error:", error);
      return [];
    }
  },

  normalizeGeneration(
    json: Parameters<typeof normalizeGeneration>[0],
    knownLanguage: string | null,
  ) {
    return normalizeGeneration(json, knownLanguage);
  },

  // Legacy support wrapper
  async generateResponse(params: {
    comment: string;
    platform: string;
    tone: string;
    extraInstructions?: string;
    businessContext?: any;
    responseType?: string;
    /** Nome de quem escreveu a review (vem da review sincronizada). */
    customerName?: string | null;
    /** RJ-13.4: língua escolhida pelo utilizador; vazio ou "auto" = a língua do cliente. */
    language?: string | null;
  }) {
      const variations = await this.generateReviewResponses({
        dynamicFields: { customerName: params.customerName || undefined },
        userId: params.businessContext?.userId,
        reviewText: params.comment,
        platform: params.platform,
        tone: params.tone,
        language: params.language || undefined,
        establishmentContext: {
            name: params.businessContext?.businessName,
            responseGuidelines: params.extraInstructions,
            type: params.businessContext?.businessType,
            location: params.businessContext?.location,
        },
        localSeoKeywords: params.businessContext?.localSeoKeywords || [],
        extraInstructions: params.extraInstructions,
      });

      const selected = variations[0]; // Default to first
      if (!selected) throw new Error("A IA não devolveu nenhuma resposta.");

      // RJ-4.6: sentimento e temas vêm da mesma chamada (antes fazia uma 4.ª chamada só para o sentimento).
      return {
          response: selected.responseText,
          sentiment: selected.sentiment,
          keywords: selected.reviewKeywords || [],
          seoKeywords: selected.seoKeywords || [],
          detectedLanguage: { language: selected?.language || "pt" },
          tokensUsed: 0
      };
  },

  async analyzeSentiment(text: string) {
      const sentiment = await this.detectSentiment(text);
      return {
          sentimentScore: sentiment === 'positive' ? 1 : sentiment === 'negative' ? -1 : 0,
          sentimentLabel: sentiment,
          emotions: {}
      };
  },
  
  calculateCreditCost(tokens: number, platform: string) {
    return 1; 
  }
};
