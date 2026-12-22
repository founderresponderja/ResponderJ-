// Em vez de server/storage.ts (usa sintaxe que o executor de testes do Node não lê): só o que estas rotas pedem.
import { eq } from "drizzle-orm";
import { db } from "./db.ts";
import { establishments, users } from "../../../shared/schema.ts";

export const storage = {
  getUser: async (id: number) => (await db.select().from(users).where(eq(users.id, id)))[0],
  // Autorização do Google a meio: a conta 1 pediu para ligar o negócio 11 (o segundo dela).
  getOAuthState: async (state: string) => (state === "pedido-do-negocio-11" ? { state, platform: "google", userId: 1, userExternalId: "user_teste", establishmentId: 11, expiresAt: new Date(Date.now() + 60_000) } : undefined),
  deleteOAuthState: async () => {},
  ensureEstablishmentForUser: async (userId: number) => (await db.select().from(establishments).where(eq(establishments.userId, userId)).limit(1))[0],
};
