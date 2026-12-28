// Auditoria de 30/11/2026 (higiene legal e traços de texto gerado por IA sem revisão).
// Falha se voltarem promessas sem prova, avaliações inventadas ou se faltarem as peças legais.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { formatPriceEur, formatEur } from "../shared/plans.ts";
import { LEGAL_VERSIONS } from "../shared/legal-versions.ts";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const PUBLIC = ["index.html", "components/LandingPage.tsx", "utils/translations.ts", "components/PricingSection.tsx", "components/AboutPage.tsx"];

test("sem promessas sem prova nem restos de texto gerado sem revisão", () => {
  const banned = [/ChatGPT/i, /GPT-4/, /GoogleMyBusiness/, /24\/7/, /\+40%/, /15 ?h\/(sem|week|semana)/i, /centenas de empresas|hundreds of companies|cientos de empresas/i,
    /Resultados comprovados|Proven results/i, /Algoritmo SEO Local|SEO Algorithm/i, /Aprendizagem contínua|Continuous learning|Aprendizaje continuo/i,
    /utilizador\(es\)|user\(s\)|usuario\(s\)/, /revolucionar|revolucionar tu/i, /Gemini 2\.5/, /que o Google adora/];
  for (const f of PUBLIC) {
    const src = read(f);
    for (const re of banned) assert.doesNotMatch(src, re, `${f}: ${re}`);
  }
});

test("metadados sem avaliações inventadas e com preços sem IVA", () => {
  const html = read("index.html") + read("scripts/structured-data.mjs");
  assert.doesNotMatch(html, /aggregateRating|\breview"?\s*:/);
  assert.match(html, /valueAddedTaxIncluded: false/);
});

test("preços: «19,99 €/mês · IVA não aplicável (art. 53.º do CIVA)» (regime isento, 03/12/2026)", () => {
  assert.equal(formatEur(19.99), "19,99 €");
  assert.equal(formatPriceEur(19.99), "19,99 €/mês · IVA não aplicável (art. 53.º do CIVA)");
  assert.equal(formatPriceEur(0), "Grátis");
  assert.match(read("components/PricingSection.tsx"), /PLANS\[id\]\.priceEur/);
});

test("rodapé: identificação legal, acessibilidade e Livro de Reclamações", () => {
  const landing = read("components/LandingPage.tsx");
  assert.match(landing, /Identificação legal/);
  assert.match(landing, /href="\/acessibilidade"/);
  assert.match(landing, /https:\/\/www\.livroreclamacoes\.pt\//);
  assert.match(read("App.tsx"), /'\/acessibilidade': 'accessibility'/);
});

test("Termos: identificação, IA com aprovação humana, uso laboral proibido, IVA e sem a plataforma ODR (fechada em 2025)", () => {
  const terms = read("components/TermsAndConditionsPage.tsx");
  for (const re of [/NIF:<\/strong> PT\d{9}/, /Nenhuma resposta é publicada sem a aprovação/, /avaliar o desempenho individual/, /isento de IVA ao abrigo do artigo 53\.º/, /Livro de Reclamações Eletrónico/, /artigo 28\.º do RGPD/]) {
    assert.match(terms, re);
  }
  assert.doesNotMatch(terms, /ec\.europa\.eu\/consumers\/odr/);
  assert.doesNotMatch(terms, /assessoria juridica|Servico|Condicoes/); // sem aviso interno nem texto sem acentos
});

test("Privacidade: subcontratantes nomeados e IA sem treino", () => {
  const p = read("components/PrivacyPolicyPage.tsx");
  for (const name of ["Google Cloud", "Vercel", "Neon", "Clerk", "Stripe", "Resend", "Expo"]) assert.match(p, new RegExp(name));
  assert.match(p, /não os usa para treinar/);
  assert.doesNotMatch(p, /Politica de Privacidade - Responder Ja|legislacao/);
});

test("versões dos documentos iguais às datas mostradas (obriga a nova aceitação)", () => {
  assert.equal(LEGAL_VERSIONS.terms, "2026-12-21"); // RJ-13.7: plano Gratuito para sempre (21/12/2026)
  assert.equal(LEGAL_VERSIONS.privacy, "2026-12-23"); // quem entrega as notificações (23/12/2026)
  assert.match(read("components/TermsAndConditionsPage.tsx"), /versão 2026-12-21/);
  assert.match(read("components/PrivacyPolicyPage.tsx"), /versão 2026-12-23/);
});

test("Sofia diz que é uma IA logo na primeira mensagem (art. 50.º, n.º 1)", () => {
  const s = read("components/SofiaChat.tsx");
  assert.match(s, /um assistente de inteligência artificial do Responder Já/);
  assert.match(s, /an artificial intelligence assistant from Responder Já/);
  assert.match(s, /un asistente de inteligencia artificial de Responder Já/);
});

test("exportação dos posts marca o que foi gerado por IA", () => {
  assert.match(read("shared/social-export.ts"), /"Gerado por IA"/);
});

test("servidor na União Europeia (Dublin), perto da base de dados em Londres", () => {
  const cfg = JSON.parse(read("vercel.json"));
  assert.deepEqual(cfg.regions, ["dub1"]);
  assert.match(read("components/PrivacyPolicyPage.tsx"), /O servidor corre em Dublin \(Irlanda\)/);
});

test("Privacidade: a Unsplash consta da lista (imagens do blog e da Sofia vêm de lá)", () => {
  const privacy = read("components/PrivacyPolicyPage.tsx");
  assert.match(privacy, /<strong>Unsplash Inc\.:<\/strong>/);
  for (const f of ["components/BlogPage.tsx", "components/SofiaChat.tsx"]) {
    if (/images\.unsplash\.com/.test(read(f))) assert.match(privacy, /Unsplash/, f);
  }
});
