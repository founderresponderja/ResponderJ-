// Em vez de server/auth.ts (Clerk): a conta vem no cabeçalho x-conta; sem ele, 401 como em produção.
import { eq } from "drizzle-orm";
import { db } from "./db.ts";
import { users } from "../../../shared/schema.ts";

export async function requireAuth(req: any, res: any, next: () => void) {
  const id = Number(req.headers["x-conta"]);
  const [user] = id ? await db.select().from(users).where(eq(users.id, id)) : [];
  if (!user) return res.status(401).json({ message: "Não autorizado" });
  req.user = user;
  req.clerkUserId = "user_teste";
  next();
}
export const requireFeature = () => (_req: any, _res: any, next: () => void) => next();
