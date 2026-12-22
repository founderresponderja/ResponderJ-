// Em vez de @google/genai, só para server/routes/social.ts (clientes de imagem e de vídeo).
import { cliente } from "./ai.ts";
export class GoogleGenAI { models = cliente.models; operations = cliente.operations; }
export class GenerateVideosOperation { name = ""; }
