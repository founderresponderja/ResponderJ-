// Gravação do perfil de redes sociais numa só instrução SQL (atómica).
//
// Antes, o PUT /api/social/profile lia o perfil, juntava as alterações no servidor e gravava o
// objeto inteiro: duas gravações ao mesmo tempo liam o mesmo estado e a última apagava o campo
// alterado pela outra. Agora é a base de dados que junta: campos novos com `||` e campos a apagar
// com `- text[]`, sobre o valor que está gravado no momento. Sem leitura antes, não há corrida.
//
// `query` tem a forma de pool.query (Neon) e de PGlite.query (testes), por isso o teste
// (tests/social-profile-store.test.ts) exercita exatamente este código.

import type { SocialProfileFields } from "./social-logic.js";

export type Query = (text: string, params: unknown[]) => Promise<{ rows: any[] }>;

/** Separa um pedido de alteração em campos a gravar e campos a apagar (null). */
export function splitProfilePatch(patch: Record<string, string | null>): { set: Record<string, string>; remove: string[] } {
  const set: Record<string, string> = {};
  const remove: string[] = [];
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) remove.push(key);
    else set[key] = value;
  }
  return { set, remove };
}

const UPSERT_SQL = `
  INSERT INTO social_profiles (user_id, establishment_id, fields, updated_at)
  VALUES ($1, $2, $3::jsonb, now())
  ON CONFLICT ON CONSTRAINT social_profiles_owner_uniq
  DO UPDATE SET fields = (social_profiles.fields || EXCLUDED.fields) - $4::text[], updated_at = now()
  RETURNING fields`;

/** Aplica o pedido ao perfil gravado (cria-o se não existir) e devolve os campos resultantes. */
export async function saveProfilePatch(
  query: Query,
  userId: number,
  establishmentId: number | null,
  patch: Record<string, string | null>,
): Promise<SocialProfileFields> {
  const { set, remove } = splitProfilePatch(patch);
  const { rows } = await query(UPSERT_SQL, [userId, establishmentId, JSON.stringify(set), remove]);
  const fields = rows[0]?.fields;
  return (typeof fields === "string" ? JSON.parse(fields) : fields || {}) as SocialProfileFields;
}
