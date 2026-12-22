// Em vez de server/storage.ts (usa sintaxe que o executor de testes do Node não lê): as contas, na base de dados de teste.
import { eq } from "drizzle-orm";
import { db } from "./db.ts";
import { users } from "../../../shared/schema.ts";

const uma = async (cond: any) => (await db.select().from(users).where(cond).limit(1))[0];
export const storage = {
  getUser: (id: number | string) => uma(eq(users.id, Number(id))),
  getUserByEmail: (email: string) => uma(eq(users.email, email)),
  getUserByStripeCustomerId: (id: string) => uma(eq(users.stripeCustomerId, id)),
  updateUser: async (id: number, dados: any) => (await db.update(users).set(dados).where(eq(users.id, id)).returning())[0],
  updateUserStripeCustomerId: async (id: number, cliente: string) => { await db.update(users).set({ stripeCustomerId: cliente }).where(eq(users.id, id)); },
};
