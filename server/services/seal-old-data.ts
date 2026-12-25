// Cifra o que foi gravado em claro antes de estas colunas serem cifradas (shared/encrypted-text.ts). Corre no agendamento
// da noite; quando já está tudo cifrado, só faz uma procura por coluna.
import { getTableName, sql } from "drizzle-orm";
import { db } from "../db.js";
import { complaints, incidentAttachments, incidents } from "../../shared/schema.js";
import { recordAppError } from "./error-tracking.js";
import { SEALED_PREFIX, seal, unseal } from "../../shared/encrypted-text.js";

/** Colunas cifradas, por tabela. tests/dados-cifrados.test.ts confirma que são as mesmas do schema. */
export const SEALED_COLUMNS = [
  { table: complaints, columns: ["from_email", "subject", "body", "response_text", "consumer_name", "consumer_email", "consumer_address", "reply_to"] },
  { table: incidents, columns: ["subject", "description", "ai_summary", "ai_reason"] },
  { table: incidentAttachments, columns: ["filename", "data_base64"] },
];

async function sealColumn(table: any, column: string, id: string, deadline: number): Promise<number> {
  const col = sql.identifier(column);
  let sealed = 0;
  // Uma de cada vez: as imagens têm megabytes.
  while (Date.now() < deadline) {
    const { rows } = await db.execute(sql`SELECT id, ${col} AS value FROM ${table}
      WHERE ${col} IS NOT NULL AND ${col} NOT LIKE ${`${SEALED_PREFIX}%`} LIMIT 1`) as { rows: any[] };
    if (!rows.length) break;
    const value = seal(rows[0].value, id);
    if (unseal(value, id) !== rows[0].value) throw new Error("a cifra não confere; nada foi alterado");
    // Só se o valor ainda for o que se leu: alguém pode ter gravado entretanto (e o que se grava já vai cifrado).
    await db.execute(sql`UPDATE ${table} SET ${col} = ${value} WHERE id = ${rows[0].id} AND ${col} = ${rows[0].value}`);
    sealed++;
  }
  return sealed;
}

/** `pending`: valores ainda em claro no fim (falta de tempo ou falha). Uma coluna que falha não pára as outras e avisa a administração. */
export async function sealOldData(opts: { deadline: number }) {
  let sealed = 0, pending = 0;
  const failed: string[] = [];
  for (const { table, columns } of SEALED_COLUMNS) {
    for (const column of columns) {
      const id = `${getTableName(table)}.${column}`, col = sql.identifier(column);
      try {
        sealed += await sealColumn(table, column, id, opts.deadline);
        const { rows } = await db.execute(sql`SELECT count(*)::int AS n FROM ${table}
          WHERE ${col} IS NOT NULL AND ${col} NOT LIKE ${`${SEALED_PREFIX}%`}`) as { rows: any[] };
        pending += rows[0].n;
      } catch (err: any) {
        // Só a causa: a mensagem do Drizzle traz os parâmetros do pedido, ou seja, o texto em claro.
        failed.push(id);
        await recordAppError({ source: "server", kind: "cifra", path: id,
          message: `Não foi possível cifrar ${id}: ${err?.cause?.message ?? (err?.query ? "pedido falhou" : err?.message)}` });
      }
    }
  }
  return { sealed, pending, failed };
}
