/**
 * Atualizações de segurança já disponíveis para os clientes. Quem tiver uma versão anterior recebe um aviso da Sofia.
 *
 * Acrescentar uma linha SÓ depois de a versão estar na loja (apps e extensão) ou em produção (site): antes disso, o aviso
 * mandava as pessoas procurar uma atualização que ainda não existe. Correções sem importância para a segurança não entram.
 */
export type AppProduct = "android" | "ios" | "extension" | "site";
/** `version`: o número da versão; no site, a data e hora da compilação com a correção (ISO, «2027-01-05T10:00:00Z»). */
export interface SecurityUpdate { product: AppProduct; version: string }

export const SECURITY_UPDATES: SecurityUpdate[] = [];

export interface AppClient { product: AppProduct; version: string }

/** Lê o cabeçalho X-RJ-App («android/1.0.0», «site/2026-12-29T10:00:00.000Z»). */
export function parseAppClient(header: unknown): AppClient | null {
  const m = /^(android|ios|extension)\/(\d{1,5}(?:\.\d{1,5}){0,3})$|^(site)\/(\d{4}-\d\d-\d\dT[\d:.]{5,12}Z)$/.exec(String(header ?? "").slice(0, 60));
  return m ? { product: (m[1] || m[3]) as AppProduct, version: m[2] || m[4] } : null;
}

function isOlder(product: AppProduct, installed: string, fixed: string): boolean {
  if (product === "site") return Date.parse(installed) < Date.parse(fixed);
  const [a, b] = [installed, fixed].map((v) => v.split(".").map(Number));
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] || 0) - (b[i] || 0);
    if (d) return d < 0;
  }
  return false;
}

/** Falta a esta versão alguma correção de segurança? Sem se saber a versão, não se avisa. */
export function needsSecurityUpdate(client: AppClient | null): boolean {
  return !!client && SECURITY_UPDATES.some((u) => u.product === client.product && isOlder(client.product, client.version, u.version));
}
