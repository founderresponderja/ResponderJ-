// Área de cliente no telemóvel e coerência de textos (01/12/2026).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("Caixa de entrada no telemóvel: lista OU avaliação escolhida, com «voltar»", () => {
  const s = read("components/Inbox.tsx");
  assert.match(s, /w-full md:w-80 flex-shrink-0 flex-col gap-3 \$\{selectedItem \? 'hidden md:flex' : 'flex'\}/);
  assert.match(s, /\$\{selectedItem \? 'block' : 'hidden md:block'\}/);
  assert.match(s, /onClick=\{showAllReviews\}[\s\S]{0,120}md:hidden/);
  assert.doesNotMatch(s, /<div className="w-80 flex-shrink-0/);
});

test("Faturação mostra o mesmo plano e créditos que o Resumo", () => {
  const s = read("components/BillingPage.tsx");
  assert.match(s, /const sub = useSubscription\(\);/);
  assert.doesNotMatch(s, /tr\("Gratuito", "Free", "Gratuito"\)|maxUsers : '∞'|monthlyResponses \|\| 10/);
});

test("Plataformas: sem «chegam em breve» e títulos com maiúscula só no início", () => {
  const tr = read("utils/translations.ts");
  assert.doesNotMatch(tr, /chegam em breve|coming soon; until then|llegan pronto/);
  for (const bad of ["Informações Gerais", "Preferências de Resposta", "Faturação e Subscrição", "Copiar Texto", "Visão Geral"]) {
    assert.doesNotMatch(read("components/BusinessProfilePage.tsx") + tr, new RegExp(bad), bad);
  }
});

// 08/12/2026: no telemóvel, Plataformas → «Gerar resposta com IA» criava outra resposta solta
// (sem review_id, sem texto à vista, sem «Refazer»). Produção: respostas 60, 61, 63 e 64 sem avaliação.
test("Plataformas não gera respostas soltas: abre a avaliação na Caixa de entrada", () => {
  const p = read("components/PlatformList.tsx");
  assert.doesNotMatch(p, /\/api\/generate-response/);
  assert.match(p, /onOpenReview\(Number\(item\.reviewId\), item\.establishmentId != null \? Number\(item\.establishmentId\) : null\)/);
  const m = read("components/MainApp.tsx");
  assert.match(m, /onOpenReview=\{openReviewInInbox\}/);
  assert.match(m, /setSelectedClientId\(clientForReview\(selectedClientId, establishmentId,/);
  assert.match(m, /openReviewId=\{inboxReviewId\}/);
});

test("Caixa de entrada abre a avaliação pedida, mesmo fora da página 1", () => {
  const s = read("components/Inbox.tsx");
  assert.match(s, /if \(focusReviewId\) url\.searchParams\.set\('reviewId', String\(focusReviewId\)\)/);
  assert.match(s, /useState<number \| null>\(openReviewId\)/);
  assert.match(s, /const showAllReviews = \(\) => \{[\s\S]{0,160}setFocusReviewId\(null\)/);
  const r = read("server/routes/inbox.ts");
  assert.match(r, /AND r\.id = \$\{reviewIdFilter\}/);
  assert.match(r, /\$\{statusCond\}\s*\$\{reviewCond\}/);
});

// 08/12/2026: no telemóvel (390 px), abrir uma geração no Social alargava a página para 445 px
// (a coluna da grelha crescia com os separadores das redes). min-w-0 deixa-a encolher.
test("Social: a coluna principal encolhe no telemóvel (sem deslizar para o lado)", () => {
  assert.match(read("components/SocialPage.tsx"), /<div className="grid lg:grid-cols-\[1fr_250px\] gap-5">\s*<div className="space-y-4 min-w-0">/);
});
