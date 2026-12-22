import { PlanId } from '../types.js';
import { buildAuthHeaders } from '../utils/api';

export async function createCheckoutSession(
  payload: { planId: PlanId },
  getToken?: () => Promise<string | null>,
) {
  // The server takes the user's identity from the Clerk token, not from the body (RJ-1.7).
  const headers = await buildAuthHeaders({ getToken });

  const res = await fetch('/api/billing/create-checkout-session', {
    method: 'POST',
    headers,
    credentials: 'include',
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Não foi possível criar sessão de pagamento.');
  }

  return res.json();
}

/** O pagamento é uma página do Stripe: não é preciso carregar o script deles no site (nem os cookies que ele põe). */
export async function redirectToCheckout(url: string) {
  if (!url) throw new Error('URL de checkout em falta.');
  window.location.href = url;
}
