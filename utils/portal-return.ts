// Regresso do portal do cliente do Stripe: o servidor manda voltar para `/?portal=return`
// (server/routes/billing.ts). A app abre «Planos e Faturação», mostra um aviso e tira o
// parâmetro do endereço, para não reaparecer ao recarregar a página.

export function readPortalReturn(search: string): { returned: boolean; cleanSearch: string } {
  const query = new URLSearchParams(search);
  const returned = query.get('portal') === 'return';
  if (!returned) return { returned: false, cleanSearch: query.toString() ? `?${query.toString()}` : '' };
  query.delete('portal');
  const rest = query.toString();
  return { returned: true, cleanSearch: rest ? `?${rest}` : '' };
}
