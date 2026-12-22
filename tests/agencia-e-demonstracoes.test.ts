// Plano Agência (22/12/2026): números do quadro e do PDF mensal, e contas de demonstração com o plano certo.
import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import { pg, criarTabela } from "./setup/base-em-memoria.ts";
import * as schema from "../shared/schema.ts";
import { AGENCY_OVERVIEW_SQL } from "../server/services/agency-overview-sql.ts";

before(async () => {
  for (const t of [schema.users, schema.establishments, schema.reviews, schema.responses, schema.socialPlatformConnections]) await criarTabela(t);
});
after(() => pg.close());

test("quadro da Agência: pendentes são as que estão por responder; a média só conta as que têm estrelas", async () => {
  await pg.exec(`
    INSERT INTO establishments (id, user_id, name) VALUES (1, 7, 'O Pátio'), (2, 7, 'Sem avaliações'), (3, 8, 'De outra agência');
    INSERT INTO reviews (id, establishment_id, platform, kind, rating, sentiment, external_response_text) VALUES
      (1, 1, 'google', 'avaliacao', 5, 'positive', NULL),              -- por responder (antes não contava)
      (2, 1, 'google', 'avaliacao', 3, 'neutral', 'Obrigado!'),        -- respondida no próprio Google (antes contava como pendente)
      (3, 1, 'google', 'avaliacao', 4, 'positive', NULL),              -- respondida pela app
      (4, 1, 'facebook', 'avaliacao', NULL, 'positive', NULL),         -- recomendação sem estrelas: pendente, fora da média (antes valia 0)
      (5, 1, 'instagram', 'comentario', NULL, NULL, NULL),             -- comentário: não é avaliação
      (6, 3, 'google', 'avaliacao', 1, 'negative', NULL),
      (7, 1, 'booking', 'avaliacao', 9, 'positive', 'Obrigado!');      -- nota fora de 1 a 5: não entra na média
    INSERT INTO responses (id, review_id, user_id, response_text, is_published, approved_at, created_at) VALUES
      (1, 3, 7, 'Obrigado, Rui!', true, now() - interval '1 day', now()),
      (2, 1, 7, 'Rascunho', false, NULL, now()),                       -- por aceitar: não é resposta dada
      (3, 2, 7, 'Antiga', false, now() - interval '20 days', now() - interval '20 days');
    INSERT INTO social_platform_connections (id, user_external_id, user_id, establishment_id, platform, status) VALUES
      (1, 'x', 7, 1, 'google', 'connected'), (2, 'x', 7, 1, 'facebook', 'disconnected');`);
  const { rows } = await pg.query<any>(AGENCY_OVERVIEW_SQL, [7, new Date(Date.now() - 7 * 86400000)]);
  assert.deepEqual(rows, [
    { clientId: 1, clientName: "O Pátio", logoUrl: null, pendingReviews: 2, averageRating: 4, responsesThisWeek: 1, connectedPlatforms: ["google"] },
    { clientId: 2, clientName: "Sem avaliações", logoUrl: null, pendingReviews: 0, averageRating: null, responsesThisWeek: 0, connectedPlatforms: [] },
  ]);
});

test("demonstração com o plano acabado ou mudado: ao entrar volta ao plano dela, sem apagar o que lá está", async () => {
  const { ensureSandboxSeeded, sandboxEmail } = await import("../server/services/sandbox.ts");
  await pg.query("INSERT INTO users (id, email, is_sandbox, subscription_plan, credits, current_period_end) VALUES (12, $1, true, 'trial', 15, now() + interval '20 days'), (13, $2, true, 'trial', 3, now() + interval '2 days')", [sandboxEmail("pro"), sandboxEmail("trial")]);
  await pg.exec("INSERT INTO establishments (id, user_id, name) VALUES (50, 12, 'Hotel Miradouro'), (51, 13, 'Café Central')");
  const pro = await ensureSandboxSeeded("pro");
  assert.equal(pro!.subscriptionPlan, "pro");
  assert.ok(pro!.currentPeriodEnd!.getTime() > Date.now());
  assert.equal((await pg.query<any>("SELECT count(*)::int AS n FROM establishments WHERE user_id = 12")).rows[0].n, 1);
  assert.equal((await ensureSandboxSeeded("trial"))!.credits, 3); // a do Gratuito não se mexe: renova no agendamento
});

test("demonstração «Membro de agência»: repõe também o plano da agência, onde o membro trabalha", async () => {
  const { ensureSandboxSeeded, sandboxEmail } = await import("../server/services/sandbox.ts");
  await pg.query("INSERT INTO users (id, email, is_sandbox, subscription_plan, agency_id, current_period_end) VALUES (14, $1, true, 'agency', NULL, now() - interval '1 day'), (15, $2, true, 'agency', 1, now() + interval '5 days')", [sandboxEmail("agencia"), sandboxEmail("membro")]);
  await pg.exec("INSERT INTO establishments (id, user_id, name) VALUES (52, 14, 'Clínica Sorriso')");
  await ensureSandboxSeeded("membro");
  const { rows } = await pg.query<any>("SELECT subscription_plan, current_period_end > now() AS ativo FROM users WHERE id = 14");
  assert.deepEqual(rows, [{ subscription_plan: "agency", ativo: true }]); // com o período acabado, a app abria em «O seu plano terminou»
});
