// Stripe sem rede para os testes da app inteira: regista as chamadas e devolve o mínimo. A assinatura dos avisos é a verdadeira.
import Verdadeiro from "stripe";

export const stripeApp = { chamadas: [] as { nome: string; args: any[] }[], subscricoes: new Map<string, any>(), pagamentos: [] as any[], emBaixo: false };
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
      list: chamada("subscriptions.list", (p) => ({ data: [...stripeApp.subscricoes.values()].filter((s) => !p?.customer || !s.customer || s.customer === p.customer) })),
      cancel: chamada("subscriptions.cancel", () => ({})), update: chamada("subscriptions.update", () => ({})),
    };
    eu.invoices = { list: chamada("invoices.list", () => ({ data: [{ id: "in_1", amount_paid: 14999, currency: "eur", status: "paid", created: 1, hosted_invoice_url: "https://invoice.stripe.com/i/dono" }] })) };
    eu.billingPortal = { sessions: { create: chamada("billingPortal.sessions.create", () => ({ url: "https://billing.stripe.com/p/session/x" })) } };
    eu.prices = { list: chamada("prices.list", () => ({ data: [{ id: "price_x" }] })) };
    eu.checkout = { sessions: {
      create: chamada("checkout.sessions.create", (p) => {
        const s = { id: `cs_${stripeApp.pagamentos.length + 1}`, url: "https://checkout.stripe.com/x", status: "open", created: Math.floor(Date.now() / 1000), customer: p.customer, metadata: p.metadata };
        stripeApp.pagamentos.push(s);
        return s;
      }),
      list: chamada("checkout.sessions.list", (p) => ({ data: stripeApp.pagamentos.filter((s) => s.customer === p.customer && s.status === p.status) })),
      expire: chamada("checkout.sessions.expire", (id) => Object.assign(stripeApp.pagamentos.find((s) => s.id === id), { status: "expired" })),
    } };
  }
}
