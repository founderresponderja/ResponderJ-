// Em vez de @google/genai nos testes da app inteira: regista os pedidos e responde com a forma pedida no esquema.
export const Type = { OBJECT: "OBJECT", STRING: "STRING", ARRAY: "ARRAY", INTEGER: "INTEGER", BOOLEAN: "BOOLEAN", NUMBER: "NUMBER" };
export const iaApp = { pedidos: [] as any[], responder: null as null | ((p: any) => any) };
export class GenerateVideosOperation { name = ""; }
export class GoogleGenAI {
  models = {
    generateContent: async (p: any) => {
      iaApp.pedidos.push(p);
      if (iaApp.responder) return iaApp.responder(p);
      const campos = p.config?.responseSchema?.properties || {};
      if (campos.variations) return { text: JSON.stringify({ sentiment: "positive", language: "pt", keywords: ["comida"], variations: [{ text: "Obrigado pela visita!", type: "concise" }, { text: "Obrigado!", type: "balanced" }, { text: "Muito obrigado!", type: "detailed" }] }) };
      if (campos.category) return { text: JSON.stringify({ category: "other", severity: "low", summary: "resumo da IA", reason: "x" }) };
      return { text: "Olá!" };
    },
    generateVideos: async (p: any) => { iaApp.pedidos.push({ video: p }); return { name: "op-1" }; },
  };
  operations = { getVideosOperation: async () => ({ done: false }) };
}
