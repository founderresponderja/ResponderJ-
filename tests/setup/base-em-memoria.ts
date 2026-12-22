/** Troca só a base de dados (Neon) por um PostgreSQL em memória. Importar antes do código a testar (com import dinâmico). */
import { register } from "node:module";

const falsa = new URL("./fakes/db.ts", import.meta.url).href;
register("data:text/javascript," + encodeURIComponent(`
export async function resolve(specifier, context, next) {
  const r = await next(specifier, context);
  return r.url.endsWith("/server/db.ts") ? next(${JSON.stringify(falsa)}, context) : r;
}
`), import.meta.url);

export const { pg, criarTabela } = await import("./fakes/db.ts");
