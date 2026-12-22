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

const ARTICLES = new Set(["o", "a", "os", "as", "the", "el", "la", "los", "las"]);
const LINKS = new Set(["de", "do", "da", "dos", "das", "del", "e", "y", "and", "of", "di", "du"]);
/** «Silva & Filhos» e «Silva e Filhos» são o mesmo nome. */
const AND = new Set(["e", "y", "and"]);
// Palavras que muitos negócios têm no nome: sozinhas não chegam para dizer que o negócio aparece.
const EVERYWHERE = new Set(["restaurante", "restaurant"]);
/** Tipos que um restaurante não é: «Hotel Central» não é o «Restaurante Central». */
const NOT_FOOD = new Set(["hotel", "hostel", "guesthouse", "resort", "spa", "loja", "tienda", "boutique", "clinica", "clinic", "dentaria", "farmacia",
  "salao", "salon", "barbearia", "cabeleireiro", "peluqueria", "imobiliaria"]);
const TYPES = new Set([...EVERYWHERE, ...NOT_FOOD, "cafe", "cafetaria", "bar", "pub", "casa", "quinta", "pastelaria", "padaria", "gelataria", "tasca", "taberna",
  "marisqueira", "churrasqueira", "cervejaria", "pizzaria", "pizzeria", "snack"]);
/** A mesma cidade noutras línguas (a resposta vem na língua da pergunta). */
const CITIES = [["lisboa", "lisbon"], ["porto", "oporto"], ["sevilla", "sevilha", "seville"], ["cordoba", "cordova"], ["coruna", "corunha"], ["zaragoza", "saragoca"],
  ["braga"], ["coimbra"], ["leiria"], ["aveiro"], ["evora"], ["setubal"], ["cascais"], ["sintra"], ["funchal"], ["madrid"], ["barcelona"], ["malaga"], ["bilbao"]];

const wordsOf = (s: string) => normalizeName(s).split(" ").filter(Boolean);

/** Palavras da cidade, também noutras línguas. Sem cidade indicada, as maiores de Portugal e Espanha. */
function cityWordsOf(city: string): Set<string> {
  const words = wordsOf(city);
  return new Set([...words, ...CITIES.filter((c) => !words.length || c.some((w) => words.includes(w))).flat()]);
}

/** Nomes próprios de um texto: palavras seguidas com maiúscula, ligadas por «de», «do»… («Pátio das Cantigas»). */
function properNames(text: string, anyCase = false): string[][] {
  const names: string[][] = [];
  let cur: string[] = [];
  let links: string[] = [];
  let end = -1;
  const close = () => { if (cur.length) names.push(cur); cur = []; links = []; };
  const src = String(text || "").replace(/\*\*/g, "").replace(/\s[1-5]\s*(estrelas|estrellas|stars?|\*+)(?=\W|$)/gi, "");
  for (const m of src.matchAll(/[\p{L}\p{N}][\p{L}\p{N}\p{M}'’&-]*/gu)) {
    const w = normalizeName(m[0]);
    // Só espaço ou «&» entre palavras do mesmo nome; pontuação separa.
    if (cur.length && !/^\s(&\s)?$/.test(src.slice(end, m.index))) close();
    end = m.index! + m[0].length;
    if (cur.length && ARTICLES.has(w) && LINKS.has(links.at(-1) ?? cur.at(-1)!)) links.push(w); // «Casa de la Abuela»
    else if (anyCase || /^[\p{Lu}\p{N}]/u.test(m[0])) {
      if (ARTICLES.has(w) && cur.length) close(); // «Visite O Pátio»: o artigo com maiúscula começa outro nome
      cur.push(...links, ...w.split(" ").filter(Boolean));
      links = [];
    } else if (cur.length && LINKS.has(w) && !AND.has(w)) links.push(w); // «Café Central e Bar Azul» são dois nomes
    else close();
  }
  close();
  return names;
}

/** O nome completo está no texto, com maiúsculas nas palavras próprias? («com sal e pimenta» não é o «Sal & Pimenta».) */
function hasFullName(text: string, biz: string[], distinct: string[], anyCase: boolean): boolean {
  const words = [...String(text || "").matchAll(/[\p{L}\p{N}][\p{L}\p{N}\p{M}]*/gu)]
    .map((m) => ({ w: normalizeName(m[0]), cap: anyCase || /^[\p{Lu}\p{N}]/u.test(m[0]) })).filter((x) => x.w && !AND.has(x.w));
  const wanted = biz.filter((w) => !AND.has(w));
  return words.some((_, i) => wanted.every((w, k) => words[i + k]?.w === w && (words[i + k].cap || !distinct.includes(w))));
}

/**
 * O negócio aparece no texto? Um nome com duas ou mais palavras próprias («Marisqueira do Lis Azul») tem de aparecer
 * completo ou com todas elas no mesmo nome. Com uma só («O Pátio»), o nome encontrado não pode ter mais nada de seu:
 * «Pátio das Cantigas» e «esplanada no pátio» são outra coisa. Sem nenhuma («Hotel Leiria», «Tasca do Zé») tem de ser
 * igual. A cidade não conta («O Pátio Leiria»). `anyCase`: o texto já é um nome («noma»), as minúsculas contam.
 */
export function mentions(text: string, businessName: string, city = "", anyCase = false): boolean {
  const biz = wordsOf(businessName);
  if (!biz.length) return false;
  // Sem cidade indicada, vale a do nome: «Ibis Lisboa» não é o «Ibis Porto».
  const cityWords = cityWordsOf(city || biz.filter((w) => CITIES.flat().includes(w)).join(" "));
  const distinct = biz.filter((w) => w.length >= 3 && !TYPES.has(w) && !LINKS.has(w) && !ARTICLES.has(w) && !cityWords.has(w));
  if (distinct.length > 1 && hasFullName(text, biz, distinct, anyCase)) return true;
  const names = properNames(text, anyCase);
  if (!distinct.length) {
    const plain = (ws: string[]) => ws.filter((w) => !ARTICLES.has(w) && !LINKS.has(w));
    const onlyGeneric = plain(biz).every((w) => TYPES.has(w) || cityWords.has(w));
    const core = (ws: string[]) => plain(ws).filter((w) => (onlyGeneric || !EVERYWHERE.has(w)) && (!cityWords.has(w) || biz.includes(w))).join(" ");
    return names.some((name) => core(name) === core(biz));
  }
  const bizTypes = biz.filter((w) => TYPES.has(w) && !EVERYWHERE.has(w));
  const bizIsRestaurant = !bizTypes.length && biz.some((w) => EVERYWHERE.has(w));
  // «Casa da Praia»: sem «Casa», «Praia» é outra coisa. «Hotel Miramar» pode aparecer só como «Miramar».
  const typeIsName = bizTypes.some((w) => LINKS.has(biz[biz.indexOf(w) + 1]));
  return names.some((name) => {
    if (!distinct.every((w) => name.includes(w))) return false;
    if (distinct.length > 1) return true;
    const types = name.filter((w) => TYPES.has(w) && !EVERYWHERE.has(w));
    // «Hotel Quinta do Lago» é a «Quinta do Lago»; «Hotel Central» não é o «Café Central».
    if (bizTypes.length && types.length && !types.some((w) => bizTypes.includes(w))) return false;
    if (bizIsRestaurant && types.some((w) => NOT_FOOD.has(w))) return false;
    if (typeIsName && !types.length) return false;
    return name.every((w) => biz.includes(w) || cityWords.has(w) || TYPES.has(w) || LINKS.has(w) || ARTICLES.has(w));
  });
}

/** «1. », «1) », «**1. », «### 1. ». */
const NUMBERED = /^(?:#{1,6}\s*)?(?:\*\*)?(\d{1,2})[.)](?:\*\*)?\s+/;
const BULLET = /^[-*•]\s+/;

/** O nome recomendado numa linha da lista: o que está a negrito, ou o que vem antes do travessão, dos dois pontos ou da vírgula. */
function headOf(line: string): string {
  const s = line.replace(NUMBERED, "").replace(BULLET, "");
  return /^\*\*(.+?)\*\*/.exec(s)?.[1] ?? s.split(/\s[–—-]\s|[:,(]\s?|\.\s/)[0];
}

/** Procura o negócio na resposta: aparece? em que lugar da lista? com que frase? */
export function findMention(answer: string, businessName: string, city = ""): Omit<VisibilityResult, "question"> {
  const lines = String(answer || "").split(/\n+/).map((l) => l.trim()).filter(Boolean);
  const numbered = lines.filter((l) => NUMBERED.test(l));
  // Primeiro os nomes recomendados: «Tasca do Zé – perto do Pátio» não é o 1.º lugar do Pátio.
  const items = numbered.length ? numbered : lines.filter((l) => BULLET.test(l));
  const i = items.findIndex((l) => mentions(headOf(l), businessName, city) || mentions(headOf(l), businessName, city, true));
  if (i >= 0) return { appears: true, position: Number(NUMBERED.exec(items[i])?.[1] ?? i + 1), excerpt: excerptOf(items[i]) };
  const line = lines.find((l) => mentions(l, businessName, city));
  return { appears: !!line, position: null, excerpt: line ? excerptOf(line) : "" };
}

function excerptOf(s: string, max = 160): string {
  const clean = s.replace(NUMBERED, "").replace(BULLET, "").replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
  return clean.length <= max ? clean : `${clean.slice(0, max - 1).replace(/\s+\S*$/, "")}…`;
}

export const countAppears = (r: VisibilityResult[] | null | undefined) => (r || []).filter((x) => x.appears).length;

/** 1.º dia do mês (UTC) em formato AAAA-MM-DD. */
export const periodOf = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString().slice(0, 10);

/** O próximo teste automático: 1.º dia do mês seguinte (a tarefa diária corre às 03:00 UTC). */
export const nextRunDate = (now: Date) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString().slice(0, 10);

/** O teste deste mês falhou e há perguntas: a tarefa diária volta a tentar na próxima noite, não no mês que vem. */
export const nextNightDate = (now: Date) => new Date(now.getTime() + (now.getUTCHours() < 3 ? 0 : 86_400_000)).toISOString().slice(0, 10);

/** Negócios com perguntas e ainda sem teste no mês $1 (AAAA-MM-01). Testado em tests/ai-visibility.test.ts (PGlite). */
export const DUE_TESTS_SQL = `SELECT e.id, e.name, s.city, s.questions, COALESCE(u.subscription_plan, u.selected_plan) AS plan
       FROM ai_visibility_settings s
       JOIN establishments e ON e.id = s.establishment_id
       JOIN users u ON u.id = e.user_id
      WHERE jsonb_array_length(s.questions) > 0
        AND NOT EXISTS (SELECT 1 FROM ai_visibility_runs r WHERE r.establishment_id = e.id AND r.period = $1)
      ORDER BY e.id LIMIT 50`;
