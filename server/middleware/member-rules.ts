// RJ-5.5: regras para membros da equipa de uma agência (sem dependências, testadas em
// tests/member-rules.test.ts).

/** Caminho de um pedido, como todas as regras o comparam: só o caminho, em minúsculas, lido como o servidor o lê («\\» é «/», «#…» não conta). */
export function rulePath(url: unknown): string {
  return String(url || "").replace(/^https?:\/\/[^/]*/i, "").split(/[?#]/)[0].replace(/\\/g, "/").toLowerCase();
}

/** Caminhos onde o membro continua a ser ele próprio (não passa a correr como o dono). */
export function memberKeepsOwnIdentity(url: string): boolean {
  const path = rulePath(url);
  // /api/account (RJ-7.1): exportar ou apagar os dados é sempre da própria pessoa.
  // /api/auth/user: os dados da própria conta.
  // /api/consents (RJ-7.2): quem aceita os termos é a pessoa, não a agência.
  return path.startsWith("/api/backoffice") || path.startsWith("/api/invitations") || path.startsWith("/api/account")
    || path.startsWith("/api/consents") || path.startsWith("/api/auth/user");
}

const MEMBER_BLOCKED: { method?: string; pattern: RegExp; what: string }[] = [
  {
    pattern: /^\/api\/billing\/(create-checkout-session|create-subscription|subscription|portal|cancel|reactivate)/,
    what: "pagamentos (só o dono da agência)",
  },
];

/** Devolve a razão do bloqueio, ou null se o membro pode fazer o pedido. */
export function memberBlockedReason(method: string, url: string): string | null {
  const path = rulePath(url);
  const m = String(method || "GET").toUpperCase();
  const hit = MEMBER_BLOCKED.find((rule) => (!rule.method || rule.method === m) && rule.pattern.test(path));
  return hit ? hit.what : null;
}

/** Última barreira das rotas que são só da própria pessoa ou do dono (pagamentos, dados e apagar a conta). */
export function refuseMember(req: any, res: any, next: () => void) {
  if (req.member) return res.status(403).json({ message: "Só o dono da conta pode fazer isto.", code: "AGENCY_MEMBER_BLOCKED" });
  next();
}

/** Quem pode gerir a equipa: o dono, ou um membro com papel de administrador. */
export function canManageTeam(input: { isOwner: boolean; memberRole?: string | null }): boolean {
  return input.isOwner || input.memberRole === "admin";
}
