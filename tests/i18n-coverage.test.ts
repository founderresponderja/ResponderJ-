// Pedido do Luís a 30/11/2026: «existe muita coisa só em português». Os ecrãs desta lista já estão em
// PT/EN/ES (useT). O teste procura texto visível em português fora de t(...): se alguém acrescentar
// texto só em português num destes ecrãs, falha. Ecrãs novos traduzidos entram nesta lista.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const TRANSLATED = [
  "MainApp", "UpgradeModal", "ReportIssueModal", "ComplaintsPage", "ReviewRequestsPage", "ExtensionPage",
  "PrivacyDataPage", "Dashboard", "BillingPage", "AgencyOverviewPage", "SocialImagesPanel", "SocialCalendarPanel", "SocialPage", "SocialProfilePanel", "BusinessProfilePage",
  "PlatformList", "AgencyClientsManager", "AgencyTeamManagement", "SofiaChat", "ConsentGate", "CookieManagementPage",
  "ReviewToPostModal", "PaperComplaintDialog", "SocialWaiting", "SocialCarouselPanel", "SocialTrendsPanel", "SocialMusicBox", "AIVisibilityPanel", "AccessibilityStatementPage", "DeleteAccountInfoPage", "NoPlanPrivacyView", "AboutPage", "InvitePage", "PublicReviewPage", "ResponseCard", "RegisterPage", "PricingPage", "LandingPage",
];
// Nomes próprios que não se traduzem.
const ALLOWED = /Livro de Reclamações|Portal da Queixa|Responder Já|Gerar resposta com Responder Já/;
const PT = /[ãõçáéíóúâêô]|\b(não|uma|você|para|com|seu|sua|está|são)\b/i;

function untranslated(src: string): string[] {
  let s = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  // tira chamadas t(...)/tr(...) (com um nível de parênteses dentro)
  s = s.replace(/\b(?:t|tr)\((?:[^()]|\([^()]*\))*\)/g, "T()");
  const hits: string[] = [];
  for (const m of s.matchAll(/>([^<>{}]*[A-Za-zÀ-ú][^<>{}]*)</g)) {
    const txt = m[1].replace(/\s+/g, " ").trim();
    if (txt && PT.test(txt) && !ALLOWED.test(txt)) hits.push(txt);
  }
  for (const m of s.matchAll(/(?:placeholder|aria-label|title|alt)="([^"]+)"/g)) {
    if (PT.test(m[1]) && !ALLOWED.test(m[1])) hits.push(m[1]);
  }
  for (const m of s.matchAll(/(?:notify(?:Error|Success)|new Error)\(\s*(['"`])([^'"`]*)\1/g)) {
    if (PT.test(m[2])) hits.push(m[2]);
  }
  return hits;
}

for (const name of TRANSLATED) {
  test(`${name}: sem texto só em português`, () => {
    const src = readFileSync(new URL(`../components/${name}.tsx`, import.meta.url), "utf8");
    assert.deepEqual(untranslated(src), []);
  });
}
