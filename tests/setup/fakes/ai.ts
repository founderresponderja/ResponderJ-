// A IA da Google, a fingir: guarda os pedidos e devolve o que o teste mandar.
type Pedido = { model: string; contents: any; config: any };

export const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

const textoDe = (c: any): string => (typeof c === "string" ? c : JSON.stringify(c));

function bem(p: Pedido) {
  if (p.config?.responseModalities) {
    return { candidates: [{ content: { parts: [{ text: "Uma mesa posta para o Natal." }, { inlineData: { mimeType: "image/png", data: PNG.toString("base64") } }] } }] };
  }
  const props = p.config?.responseSchema?.properties || {};
  if (props.slides) {
    const n = Number(props.slides.minItems || 3);
    return { text: JSON.stringify({ style: "luz quente", slides: Array.from({ length: n }, (_, i) => ({ overlayText: `Passo ${i + 1}`, imagePrompt: `mesa de Natal ${i + 1}`, description: `Imagem ${i + 1}` })) }) };
  }
  if (p.config?.responseSchema) {
    const rede = (r: string) => ({ content: `Texto para ${r}. #natal`, imagePrompt: `mesa de Natal para ${r}` });
    return { text: JSON.stringify(Object.fromEntries(Object.keys(props).map((r) => [r, rede(r)]))), usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 20, totalTokenCount: 30 } };
  }
  return { text: textoDe(p.contents).includes("translate") || textoDe(p.contents).includes("Translate") ? "Christmas menu." : "Menu de Natal." };
}

export const ai = {
  pedidos: [] as Pedido[],
  videos: [] as any[],
  responder: bem as (p: Pedido) => any,
  /** Demora da IA em ms: sem ela, dois pedidos ao mesmo tempo nunca se cruzavam. */
  demora: 0,
  /** Estado de cada pedido de vídeo na Google, por nome (operacao-1 = clipe, operacao-2 = extensão…). */
  operacoes: {} as Record<string, any>,
  repor() { ai.pedidos = []; ai.videos = []; ai.responder = bem; ai.operacoes = {}; ai.demora = 0; },
};

const esperar = () => new Promise((r) => setTimeout(r, ai.demora));

export const cliente = {
  models: {
    generateContent: async (p: Pedido) => { ai.pedidos.push(p); await esperar(); return ai.responder(p); },
    generateVideos: async (p: any) => { ai.videos.push(p); return { name: `operacao-${ai.videos.length}` }; },
  },
  operations: { getVideosOperation: async (p: any) => { await esperar(); return ai.operacoes[p.operation.name] ?? { done: false }; } },
};
