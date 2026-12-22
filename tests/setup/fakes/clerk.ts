// Em vez de @clerk/backend: a sessão de teste é «sessao:ck<id da conta>».
export const clerkFalso = { apagados: [] as string[], utilizadores: new Map<string, { email: string }>() };
export async function verifyToken(token: string) {
  if (!String(token).startsWith("sessao:")) throw new Error("sessão inválida");
  return { sub: String(token).slice(7) };
}
export function createClerkClient() {
  return { users: {
    getUser: async (id: string) => {
      const u = clerkFalso.utilizadores.get(id);
      if (!u) throw new Error("não existe");
      return { firstName: "", lastName: "", primaryEmailAddress: { emailAddress: u.email, verification: { status: "verified" } } };
    },
    deleteUser: async (id: string) => { clerkFalso.apagados.push(id); return {}; },
  } };
}
