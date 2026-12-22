// Stripe sem rede para os testes da app inteira: regista as chamadas e devolve o mínimo. A assinatura dos avisos é a verdadeira.
import Verdadeiro from "stripe";

export const stripeApp = { chamadas: [] as { nome: string; args: any[] }[], subscricoes: new Map<string, any>(), emBaixo: false };
const chamada = (nome: string, resposta: (...a: any[]) => any) => async (...args: any[]) => {
  stripeApp.chamadas.push({ nome, args });
  if (stripeApp.emBaixo) throw new Error("Stripe indisponível");
  return resposta(...args);
};
export default class Stripe extends (Verdadeiro as any) {
  constructor(...args: any[]) {
    super(...args);
    const eu = this as any;
    eu.customers = { create: chamada("customers.create", () => ({ id: "cus_novo" })), del: chamada("customers.del", () => ({})), list: chamada("customers.list", () => ({ data: [] })) };
    eu.paymentMethods = { attach: chamada("paymentMethods.attach", () => ({})) };
    eu.subscriptions = {
      create: chamada("subscriptions.create", (p) => ({ id: "sub_nova", status: "incomplete", customer: p.customer, items: { data: [] } })),
      retrieve: chamada("subscriptions.retrieve", (id) => { const s = stripeApp.subscricoes.get(id); if (!s) throw new Error(`No such subscription: ${id}`); return s; }),
      list: chamada("subscriptions.list", () => ({ data: [...stripeApp.subscricoes.values()] })),
      cancel: chamada("subscriptions.cancel", () => ({})), update: chamada("subscriptions.update", () => ({})),
    };
    eu.invoices = { list: chamada("invoices.list", () => ({ data: [{ id: "in_1", amount_paid: 14999, currency: "eur", status: "paid", created: 1, hosted_invoice_url: "https://invoice.stripe.com/i/dono" }] })) };
    eu.billingPortal = { sessions: { create: chamada("billingPortal.sessions.create", () => ({ url: "https://billing.stripe.com/p/session/x" })) } };
    eu.prices = { list: chamada("prices.list", () => ({ data: [{ id: "price_x" }] })) };
    eu.checkout = { sessions: { create: chamada("checkout.sessions.create", () => ({ id: "cs_1", url: "https://checkout.stripe.com/x" })) } };
  }
}
