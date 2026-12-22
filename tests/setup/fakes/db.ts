// Em vez de server/db.ts (Neon): o mesmo Drizzle sobre um PostgreSQL em memória.
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { getTableConfig } from "drizzle-orm/pg-core";
import * as schema from "../../../shared/schema.ts";

export const pg = new PGlite();
export const db = drizzle(pg, { schema });
export const pool = {
  query: async (text: string, params?: unknown[]) => {
    // Demora de rede, como no Neon: sem ela, dois pedidos ao mesmo tempo nunca se cruzam entre gravar e contar.
    await new Promise((r) => setTimeout(r, 5));
    const r = await pg.query<any>(text, params as any[]);
    return { rows: r.rows, rowCount: r.rows.length || r.affectedRows || 0 };
  },
};

/** Cria a tabela com as colunas do schema (sem as regras: as tabelas do Social vêm das migrações reais). */
export async function criarTabela(table: any) {
  const c = getTableConfig(table);
  await pg.exec(`CREATE TABLE "${c.name}" (${c.columns.map((x) => `"${x.name}" ${x.getSQLType()}${x.primary ? " PRIMARY KEY" : ""}`).join(", ")});`);
}
