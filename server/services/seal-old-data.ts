// Cifra o que foi gravado em claro antes de estas colunas serem cifradas (shared/encrypted-text.ts). Corre no agendamento
// da noite; quando já está tudo cifrado, só faz uma procura por coluna.
import { createHash } from "node:crypto";
import { getTableName, sql } from "drizzle-orm";
import { db } from "../db.js";
import { complaints, incidentAttachments } from "../../shared/schema.js";
import { SEALED_PREFIX, seal, unseal } from "../../shared/encrypted-text.js";

/** Colunas cifradas, por tabela. tests/dados-cifrados.test.ts confirma que são as mesmas do schema. */
export const SEALED_COLUMNS = [
  { table: complaints, columns: ["from_email", "subject", "body", "response_text", "consumer_name", "consumer_email", "consumer_address", "reply_to"] },
  { table: incidentAttachments, columns: ["data_base64"] },
];

export async function sealOldData(opts: { deadline: number }) {
  let sealed = 0;
  for (const { table, columns } of SEALED_COLUMNS) {
    const name = getTableName(table);
    for (const column of columns) {
      const col = sql.identifier(column);
      // Uma de cada vez: as imagens têm megabytes.
      while (Date.now() < opts.deadline) {
        const { rows } = await db.execute(sql`SELECT id, ${col} AS value FROM ${table}
          WHERE ${col} IS NOT NULL AND ${col} NOT LIKE ${`${SEALED_PREFIX}%`} LIMIT 1`) as { rows: any[] };
        if (!rows.length) break;
        const id = `${name}.${column}`;
        const value = seal(rows[0].value, id);
        if (unseal(value, id) !== rows[0].value) throw new Error(`Cifra de ${id} não confere; nada foi alterado.`);
        // Só se o valor ainda for o que se leu: alguém pode ter gravado entretanto (e o que se grava já vai cifrado).
        // Compara-se a impressão, não o texto: se o pedido falhar, o erro que fica nos registos traz os parâmetros.
        const before = createHash("md5").update(rows[0].value).digest("hex");
        await db.execute(sql`UPDATE ${table} SET ${col} = ${value} WHERE id = ${rows[0].id} AND md5(${col}) = ${before}`);
        sealed++;
      }
    }
  }
  return { sealed };
}
