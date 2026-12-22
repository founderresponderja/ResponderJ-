// Em vez de server/db.ts nos testes da app inteira: PostgreSQL em memória (as tabelas vêm das migrações).
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "../../../shared/schema.ts";

export const pg = new PGlite();
export const db = drizzle(pg, { schema });
export const pool = {
  query: async (texto: string, valores?: unknown[]) => {
    const r = await pg.query<any>(texto, valores as any[]);
    return { rows: r.rows, rowCount: r.rows.length || r.affectedRows || 0 };
  },
  connect: async () => ({ query: pool.query, release() {} }),
};
export async function ensureDatabaseConnection() {}
