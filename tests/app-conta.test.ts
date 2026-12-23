// App (22/12/2026, prova do Luís no telemóvel): conta de administração sem plano, e Google acabado de ligar.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { nomePlano, semPlano } from "../mobile/src/lib/plans.ts";
import { PLANS } from "../shared/plans.ts";

const ler = (f: string) => readFileSync(new URL(`../mobile/src/app/(app)/${f}`, import.meta.url), "utf8");

test("app: nomes dos planos iguais aos do site", () => {
  for (const [id, plano] of Object.entries(PLANS)) assert.equal(nomePlano(id), plano.label);
});

test("app: uma conta de administração não aparece como «Gratuito, 0 de 15 respostas»", () => {
  assert.deepEqual([semPlano("super_admin"), semPlano("operator"), semPlano("customer"), semPlano(undefined)], [true, true, false, false]);
  const ecra = ler("settings.tsx");
  assert.match(ecra, /semPlano\(conta\.role\) \? t\('Conta de administração'/);
  assert.match(ecra, /semPlano\(conta\?\.role\) \? null : <Linha titulo=\{t\('Respostas restantes este mês'/);
});

test("app: ao ligar o Google importa logo as avaliações, como no site", () => {
  const ecra = ler("platforms.tsx");
  assert.match(ecra, /platform === 'google' && status === 'connected'\) \{ await carregar\(\); await importar\(establishmentId\); \}/);
  assert.match(ecra, /\/platforms\/sync\/google\?establishmentId=\$\{negocio\}/);
});
