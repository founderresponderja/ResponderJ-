import { uiLang } from './i18n-core';

/** Data e hora da compilação do site (vite.config.ts). Não existe nos testes. */
declare const __BUILD_AT__: string;
const SITE_VERSION = typeof __BUILD_AT__ === 'string' ? { 'X-RJ-App': `site/${__BUILD_AT__}` } : {};

/**
 * Builds standard auth headers for app API calls.
 * - Always sets Content-Type: application/json.
 * - Adds Authorization: Bearer {jwt} if a token is provided.
 *
 * Pass getToken from useAuth() (clerk) as the second arg.
 */
export async function buildAuthHeaders(
  options: { getToken?: () => Promise<string | null> } = {}
): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    // Língua escolhida no site: o servidor escreve as mensagens de erro nela (server/i18n).
    'X-RJ-Lang': uiLang(),
    // Uma página aberta há dias não tem as correções que saíram entretanto: a Sofia avisa.
    ...SITE_VERSION,
  };
  if (options.getToken) {
    const clerkToken = await options.getToken();
    if (clerkToken) headers['Authorization'] = `Bearer ${clerkToken}`;
  }
  return headers;
}
