import Stripe from "stripe";

const stripeSecret = process.env.STRIPE_SECRET_KEY;
if (!stripeSecret) {
  throw new Error("Missing STRIPE_SECRET_KEY");
}

const stripe = new Stripe(stripeSecret, {
  apiVersion: "2025-07-30.basil",
});

const plans = [
  {
    id: "trial",
    name: "Gratuito",
    amount: 0,
    description: "Gratuito para sempre, 15 respostas IA por mes, sem cartao",
  },
  {
    id: "starter",
    name: "Starter",
    amount: 1999,
    description: "50 respostas IA, 1 utilizador",
  },
  {
    id: "pro",
    name: "Profissional",
    amount: 4999,
    description: "150 respostas IA, 1 utilizador, suporte prioritario",
  },
  {
    id: "agency",
    name: "Agencia/Enterprise",
    amount: 14999,
    description: "500 respostas IA, 5 utilizadores, suporte prioritario",
  },
];

for (const plan of plans) {
  const product = await stripe.products.create({
    name: `Responder Ja - ${plan.name}`,
    description: plan.description,
    metadata: { planId: plan.id },
  });

  const price = await stripe.prices.create({
    currency: "eur",
    unit_amount: plan.amount,
    recurring: { interval: "month" },
    product: product.id,
    nickname: plan.name,
    metadata: {
      planId: plan.id,
      trialDays: "0", // RJ-13.7: o Gratuito não é um teste, não tem dias
    },
  });

  console.log(`${plan.id}: product=${product.id} price=${price.id}`);
}
