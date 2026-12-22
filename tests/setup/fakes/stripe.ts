// Stripe sem rede: a assinatura dos avisos é a verdadeira; as chamadas à API ficam em memória.
import Verdadeiro from "stripe";

export const stripeFalso = { subscricoes: new Map<string, any>(), checkouts: [] as any[] };
export default class Stripe extends (Verdadeiro as any) {
  constructor(...args: any[]) {
    super(...args);
    const eu = this as any;
    eu.subscriptions = { retrieve: async (id: string) => { const s = stripeFalso.subscricoes.get(id); if (!s) throw new Error(`No such subscription: ${id}`); return s; } };
    eu.invoices = { list: async () => ({ data: [] }) };
    eu.prices = { list: async ({ lookup_keys: [chave] }: any) => ({ data: [{ id: `price_${chave}` }] }) };
    eu.checkout = { sessions: { create: async (p: any) => { stripeFalso.checkouts.push(p); return { id: "cs_1", url: "https://checkout.stripe.com/c/pay/cs_1" }; } } };
  }
}
