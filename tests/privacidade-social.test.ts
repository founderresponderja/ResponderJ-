// Política de Privacidade 2026-12-10: fotos e vídeos do Social (aprovada pelo Luís a 10/12/2026).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LEGAL_VERSIONS } from "../shared/legal-versions.ts";
import { MEDIA_LIMITS } from "../shared/social-media.ts";

const page = readFileSync(new URL("../components/PrivacyPolicyPage.tsx", import.meta.url), "utf8");

test("nova versão da Privacidade obriga a nova aceitação e bate certo com a data da página", () => {
  assert.ok(LEGAL_VERSIONS.privacy >= "2026-12-10"); // a extensão de Chrome mudou-a depois
  assert.match(page, new RegExp(`versão ${LEGAL_VERSIONS.privacy}`));
});

test("a política descreve fotos, vídeos, o Veo nos EUA e os 30 dias", () => {
  assert.match(page, /<strong>Fotos e vídeos:<\/strong>/);
  assert.match(page, /modelo Veo da Google/);
  assert.match(page, /us-central1/);
  assert.match(page, /texto do post \(que pode descrever o que a IA viu nas fotos\)/);
  assert.doesNotMatch(page, /Veo[^<]*perfil do negócio/, "o Veo não recebe o perfil (buildVideoPrompt)");
  assert.match(page, /Textos criados no módulo Redes sociais:<\/strong> enquanto a conta existir/);
  assert.doesNotMatch(page, /ninguém lhes consegue aceder/, "endereços assinados valem 15 min e o projeto Google lê o bucket");
  assert.match(page, /o que vê \(e, nos vídeos, o que ouve\)/);
  const social = readFileSync(new URL("../server/routes/social.ts", import.meta.url), "utf8");
  assert.match(social, /SOCIAL_VIDEO_LOCATION \|\| "us-central1"/, "se a região mudar, a política tem de mudar");
  assert.match(page, /Frankfurt/);
  assert.equal(MEDIA_LIMITS.retentionDays, 30, "se o prazo mudar, a política tem de mudar também");
  assert.match(page, /no módulo Redes sociais:<\/strong> 30 dias/);
});

test("Termos (desde 2026-12-10): fotos com autorização de quem aparece e 30 dias mesmo ao apagar a conta", () => {
  const terms = readFileSync(new URL("../components/TermsAndConditionsPage.tsx", import.meta.url), "utf8");
  assert.equal(LEGAL_VERSIONS.terms, "2026-12-30"); // o máximo de textos por mês mudou os Termos depois
  assert.match(terms, /versão 2026-12-30/);
  assert.match(terms, /Só enviar fotos e vídeos que pode usar, com autorização das pessoas que lá aparecem/);
  assert.match(terms, /apagados automaticamente ao fim de 30 dias, mesmo que a conta seja apagada antes/);
});
