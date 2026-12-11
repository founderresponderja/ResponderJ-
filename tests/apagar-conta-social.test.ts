// Ecrã «Apagar a minha conta» (opção A, escolhida pelo Luís a 11/12/2026): as fotos e os vídeos do Social
// não são apagados com a conta; saem do bucket pela regra lifecycle de 30 dias. O ecrã tem de o dizer.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MEDIA_LIMITS } from "../shared/social-media.ts";

const page = readFileSync(new URL("../components/PrivacyDataPage.tsx", import.meta.url), "utf8");

test("apagar a conta avisa dos 30 dias das fotos e vídeos (PT/EN/ES)", () => {
  assert.equal(MEDIA_LIMITS.retentionDays, 30, "se o prazo mudar, o ecrã de apagar a conta tem de mudar também");
  assert.match(page, /As fotos e os vídeos das Redes sociais, enviados ou criados com IA, deixam de estar acessíveis pela conta e são apagados automaticamente ao fim de 30 dias, contados desde que foram enviados ou criados\./);
  assert.match(page, /Social media photos and videos, uploaded or created with AI, stop being accessible through the account and are deleted automatically after 30 days, counted from when they were uploaded or created\./);
  assert.match(page, /Las fotos y los vídeos de Redes sociales, enviados o creados con IA, dejan de estar accesibles desde la cuenta y se eliminan automáticamente al cabo de 30 días, contados desde que se enviaron o crearon\./);
});

test("o aviso não promete prazo nem acesso que o código não garante", () => {
  // A regra lifecycle da Google é assíncrona (pode passar do dia 30) e um URL assinado já entregue vale 15 min.
  assert.doesNotMatch(page, /até 30 dias|up to 30 days|hasta 30 días/);
  assert.doesNotMatch(page, /acessíveis de imediato|accessible immediately|accesibles de inmediato/);
});
