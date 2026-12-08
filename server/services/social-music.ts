/**
 * Social · Música sugerida (maqueta aprovada pelo Luís a 08/12/2026; decisões: só estilos e palavras de
 * pesquisa, sem nomes de canções; Instagram, TikTok e Facebook). Vem na mesma geração dos textos.
 *
 * As APIs das redes não deixam usar a biblioteca de música delas: a pessoa escolhe a música na própria
 * rede. Sem nomes de canções porque a IA não sabe o que está na biblioteca de cada conta (as contas de
 * empresa só têm a biblioteca comercial) e podia inventar. Funções puras: tests/social-music.test.ts.
 */
import type { SocialPlatform } from "./social-logic.js";

export const MUSIC_PLATFORMS: readonly SocialPlatform[] = ["instagram", "tiktok", "facebook"];
export const MUSIC_COUNT = 3;

export interface MusicSuggestion {
  /** Estilo e instrumentos («Acústico calmo, guitarra»). */
  style: string;
  /** Ritmo («~90 BPM», «lento»). */
  tempo: string;
  /** Quando usar, na língua do post. */
  use: string;
  /** 2-4 palavras para escrever na pesquisa de música da rede (nunca títulos nem artistas). */
  search: string;
}

/** Instrução para a IA (juntar ao pedido dos textos quando há Instagram, TikTok ou Facebook). */
export function musicPromptLine(lang: string): string {
  return `For instagram, tiktok and facebook also write music: exactly ${MUSIC_COUNT} soundtrack suggestions for a Reel or short video of this post. Each has style (genre and instruments), tempo (approximate BPM or slow/medium/fast), use (when it fits, one short sentence in ${lang}) and search (2-4 generic words to type in the network's music search, in English or ${lang}). NEVER song titles, artist names, band names or lyrics.`;
}

export const musicSchema = {
  type: "ARRAY",
  items: {
    type: "OBJECT",
    properties: { style: { type: "STRING" }, tempo: { type: "STRING" }, use: { type: "STRING" }, search: { type: "STRING" } },
    required: ["style", "search"],
  },
} as const;

const clean = (v: unknown, max: number) => {
  const s = typeof v === "string" ? v.replace(/\u0000/g, "").replace(/\s+/g, " ").trim().replace(/^["'«»“”]+|["'«»“”]+$/g, "") : "";
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
};

/** As sugestões de música de uma rede (vazio nas redes sem música ou se a IA não as deu). */
export function parseMusic(platform: SocialPlatform, raw: unknown): MusicSuggestion[] {
  if (!MUSIC_PLATFORMS.includes(platform) || !Array.isArray(raw)) return [];
  return raw.map((m: any) => ({ style: clean(m?.style, 80), tempo: clean(m?.tempo, 30), use: clean(m?.use, 160), search: clean(m?.search, 60) }))
    .filter((m) => m.style && m.search)
    .slice(0, MUSIC_COUNT);
}
