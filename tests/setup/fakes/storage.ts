// Em vez de server/storage.ts (usa sintaxe que o executor de testes do Node não lê): só o que estas rotas pedem.
import { eq } from "drizzle-orm";
import { db } from "./db.ts";
import { establishments, responses, users } from "../../../shared/schema.ts";

/** Autorização do Google a meio: a conta 1 pediu para ligar o negócio 11 (o segundo dela). */
export const PEDIDO_DO_NEGOCIO_11 = "11".repeat(16);
const estados = new Map<string, any>([[PEDIDO_DO_NEGOCIO_11, {
  state: PEDIDO_DO_NEGOCIO_11, platform: "google", userId: 1, userExternalId: "user_teste", establishmentId: 11, meta: {}, expiresAt: new Date(Date.now() + 60_000),
}]]);

export const storage = {
  getUser: async (id: number) => (await db.select().from(users).where(eq(users.id, id)))[0],
  getOAuthState: async (state: string) => estados.get(state),
  createOAuthState: async (linha: any) => { estados.set(linha.state, linha); return linha; },
  deleteOAuthState: async (state: string) => { estados.delete(state); },
  cleanupExpiredOAuthStates: async () => {},
  getAutomationRules: async () => [] as any[],
  createAiResponse: async (linha: any) => (await db.insert(responses).values(linha).returning())[0],
  ensureEstablishmentForUser: async (userId: number) => (await db.select().from(establishments).where(eq(establishments.userId, userId)).limit(1))[0],
};
