// Em vez de server/storage.ts (usa sintaxe que o executor de testes do Node não lê): só o que estas rotas pedem.
import { eq } from "drizzle-orm";
import { db } from "./db.ts";
import { establishments } from "../../../shared/schema.ts";

export const storage = {
  ensureEstablishmentForUser: async (userId: number) => (await db.select().from(establishments).where(eq(establishments.userId, userId)).limit(1))[0],
};
