// CSP em observação (vercel.json): o que a regra completa bloquearia, em palavras, para a Saúde técnica.

/** null: vem de uma extensão do navegador, não do site. Só a origem do endereço: o resto pode trazer códigos. */
export function cspMessage(e: { effectiveDirective: string; blockedURI: string; sourceFile?: string | null }): string | null {
  // O navegador reduz estes endereços ao esquema, com ou sem «:» (chrome-extension, moz-extension, safari-web-extension).
  if ([e.blockedURI, e.sourceFile].some((v) => /^[a-z-]+-extension(:|$)/.test(v || ''))) return null;
  let blocked = e.blockedURI || 'inline';
  try { const u = new URL(blocked); blocked = u.origin === 'null' ? u.protocol : u.origin; } catch { /* «inline», «eval», «data»… */ }
  return `CSP: ${e.effectiveDirective} bloquearia ${blocked}`;
}
