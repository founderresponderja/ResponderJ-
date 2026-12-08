/**
 * Sofia da página inicial no servidor Express (desenvolvimento local e qualquer pedido que não passe
 * pelo atalho de api/index.ts). Usa as MESMAS instruções, validação e limpeza de texto da Sofia
 * pública (server/services/sofia-public.ts).
 *
 * Antes tinha instruções próprias, desatualizadas: tratava o visitante por «tu», anunciava um modelo
 * de IA e funcionalidades que não existem e dava um email de suporte que não é o nosso
 * (tests/sofia-public.test.ts).
 */
import { Router } from "express";
import { lazyGenAI, mainModel, thinkingConfigFor } from "../services/genai-client.js";
import { rateLimitMiddleware } from "../performance-optimizations.js";
import { preparePublicChat, toPlainText } from "../services/sofia-public.js";

const router = Router();
const ai = lazyGenAI; // cliente único (AI Studio ou Agent Platform)

export const SOFIA_DOWN = "A Sofia não está disponível neste momento. Tente outra vez daqui a pouco.";

router.post("/chat", rateLimitMiddleware(20, 60000), async (req, res) => {
  const prepared = preparePublicChat(req.body);
  if (prepared.ok === false) {
    const refused = prepared as { status: number; error: string };
    return res.status(refused.status).json({ error: refused.error, message: refused.error });
  }
  try {
    const response = await ai.models.generateContent({
      model: mainModel(),
      contents: prepared.prompt,
      config: {
        systemInstruction: prepared.systemInstruction,
        temperature: 0.7,
        maxOutputTokens: 1024,
        ...thinkingConfigFor(mainModel()),
      },
    });
    res.json({ response: toPlainText(response.text || ""), timestamp: new Date().toISOString() });
  } catch (error: any) {
    console.error("[sofia] erro da IA (rota Express):", error?.message || error);
    res.status(500).json({ error: SOFIA_DOWN, message: SOFIA_DOWN });
  }
});

export default router;
