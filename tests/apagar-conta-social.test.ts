// Ecrã «Apagar a minha conta» (opção A, escolhida pelo Luís a 11/12/2026): as fotos e os vídeos do Social
// não são apagados com a conta; saem do bucket pela regra lifecycle de 30 dias. O ecrã tem de o dizer.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MEDIA_LIMITS } from "../shared/social-media.ts";

const page = readFileSync(new URL("../components/PrivacyDataPage.tsx", import.meta.url), "utf8");

test("apagar a conta avisa dos 30 dias das fotos e vídeos (PT/EN/ES)", () => {
  assert.equal(MEDIA_LIMITS.retentionDays, 30, "se o prazo mudar, o ecrã de apagar a conta tem de mudar também");
  assert.match(page, /As fotos e os vídeos das Redes sociais deixam de estar acessíveis de imediato e são apagados automaticamente até 30 dias depois de terem sido enviados\./);
  assert.match(page, /Social media photos and videos stop being accessible immediately and are deleted automatically up to 30 days after they were uploaded\./);
  assert.match(page, /Las fotos y los vídeos de Redes sociales dejan de estar accesibles de inmediato y se eliminan automáticamente hasta 30 días después de haberse enviado\./);
});

test("a mensagem de conta apagada repete o aviso dos 30 dias (PT/EN/ES)", () => {
  assert.match(page, /As fotos e os vídeos das Redes sociais saem do armazenamento até 30 dias depois do envio\./);
  assert.match(page, /Social media photos and videos leave storage up to 30 days after upload\./);
  assert.match(page, /Las fotos y los vídeos de Redes sociales salen del almacenamiento hasta 30 días después del envío\./);
});
