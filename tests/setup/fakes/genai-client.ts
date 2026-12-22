// Em vez de server/services/genai-client.ts: IA «ligada» por conta de serviço, sem rede.
import { cliente } from "./ai.ts";
export const genAIConfig = () => ({ provider: "agent-platform", configured: true, options: { vertexai: true, project: "projeto-de-teste" }, description: "teste" });
export const mainModel = () => "gemini-3.5-flash";
export const thinkingConfigFor = () => ({});
export const requireGenAI = () => cliente as any;
