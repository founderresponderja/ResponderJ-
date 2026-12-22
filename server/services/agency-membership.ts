// Um membro da equipa continua ativo na agência deste dono? Usado no que sobrevive à sessão: chaves da extensão e telemóveis.
import { pool } from "../db.js";

/** Condição SQL: `member` é membro ativo de uma agência de `owner` (colunas ou parâmetros da consulta, nunca texto de fora). */
export const ACTIVE_MEMBER_SQL = (owner: string, member: string) =>
  `EXISTS (SELECT 1 FROM agency_members m JOIN agencies a ON a.id = m.agency_id
            WHERE a.owner_id = ${owner} AND m.user_id = ${member} AND m.status = 'active')`;

export async function isActiveMember(ownerId: number, memberId: number): Promise<boolean> {
  const { rows } = await pool.query(`SELECT ${ACTIVE_MEMBER_SQL("$1", "$2")} AS ok`, [ownerId, memberId]);
  return rows[0]?.ok === true;
}
