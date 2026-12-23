// Colunas guardadas cifradas na base de dados (reclamações e imagens dos reportes). Só o servidor importa este ficheiro.
// Quem lê ou grava pelo Drizzle vê texto normal; na base de dados fica AES-256-GCM. SQL escrito à mão vê o texto cifrado:
// não se pode procurar nem comparar por estas colunas.
// A chave sai da ENCRYPTION_KEY uma vez por arranque (server/encryption.ts calcula uma por valor: numa lista de
// reclamações eram segundos). O nome da coluna entra na assinatura: um valor copiado para outra coluna não abre.
import { createCipheriv, createDecipheriv, pbkdf2Sync, randomBytes } from "node:crypto";
import { customType } from "drizzle-orm/pg-core";

/** Início de todos os valores cifrados. O que não começa assim foi gravado antes de haver cifra e lê-se como está. */
export const SEALED_PREFIX = "rjc1:";

let cached: { secret: string; key: Buffer } | null = null;
function key(): Buffer {
  const secret = process.env.ENCRYPTION_KEY || (process.env.NODE_ENV === "production" ? "" : "desenvolvimento");
  if (!secret) throw new Error("ENCRYPTION_KEY em falta: não se guardam nem leem dados cifrados.");
  if (cached?.secret !== secret) cached = { secret, key: pbkdf2Sync(secret, "responder-ja/colunas/v1", 100_000, 32, "sha512") };
  return cached.key;
}

export function seal(plain: string, column: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from(column));
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return SEALED_PREFIX + Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
}

/** Falha com erro se a chave não for a certa ou o valor tiver sido mexido: nunca devolve vazio, que passava por "sem texto". */
export function unseal(stored: string, column: string): string {
  if (!stored.startsWith(SEALED_PREFIX)) return stored;
  try {
    const raw = Buffer.from(stored.slice(SEALED_PREFIX.length), "base64");
    const decipher = createDecipheriv("aes-256-gcm", key(), raw.subarray(0, 12), { authTagLength: 16 });
    decipher.setAAD(Buffer.from(column));
    decipher.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
  } catch (err: any) {
    throw new Error(`Não foi possível decifrar ${column}: ${err?.message}`);
  }
}

/** Coluna de texto cifrada. `id` é "tabela.coluna" e não pode mudar depois de haver dados. */
export const encryptedText = (name: string, id: string) => customType<{ data: string; driverData: string }>({
  dataType: () => "text",
  toDriver: (value) => seal(value, id),
  fromDriver: (value) => unseal(value, id),
})(name);
