// Nome provisório dado a um negócio criado sozinho (storage.ensureEstablishmentForUser) quando a
// conta ainda não tem nome de empresa. Não é um nome real: nunca deve aparecer em textos gerados
// («… do O meu negócio», «#OMeuNegocio»), nem nos posts nem nas respostas às avaliações.
export const PLACEHOLDER_BUSINESS_NAME = "O meu negócio";

/** O nome do negócio, ou undefined se estiver vazio ou for o nome provisório. */
export function realBusinessName(name?: string | null): string | undefined {
  const n = String(name ?? "").trim();
  if (!n) return undefined;
  const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ");
  return norm(n) === norm(PLACEHOLDER_BUSINESS_NAME) ? undefined : n;
}
