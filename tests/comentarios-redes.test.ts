// RJ-16.2 (maqueta aprovada a 21/12/2026): comentários do Instagram e do Facebook na Caixa de entrada.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { COMMENT_INSTRUCTION, FACEBOOK_SCOPES, mapInstagramComments, mapPageComments } from "../server/services/facebook-logic.ts";
import { publishModeFor } from "../shared/publish-modes.ts";
import { plataformaParaRetirar } from "../shared/retirar-resposta.ts";
import { MESSAGES } from "../server/i18n/messages.ts";

const PAGE = "111";
// Dados inventados.
const post = {
  id: "111_9", message: "Menu de Ano Novo: começamos 2027 com…", created_time: "2026-12-28T10:00:00+0000", permalink_url: "https://www.facebook.com/111/posts/9",
  comments: { data: [
    { id: "c1", message: "Aceitam reservas para 8 pessoas?", created_time: "2026-12-29T09:00:00+0000", from: { id: "u1", name: "Pedro Neves" } },
    { id: "c2", message: "Obrigado a todos!", from: { id: PAGE, name: "O Pátio" } }, // da própria página
    { id: "c3", message: "Já respondido", from: { id: "u2", name: "Ana" }, comments: { data: [{ from: { id: PAGE } }] } },
    { id: "c4", message: "   ", from: { id: "u3", name: "Rui" } }, // vazio
  ] },
};

test("Facebook: só comentários de clientes ainda sem resposta da página, com a publicação", () => {
  const out = mapPageComments(post, PAGE);
  assert.deepEqual(out.map((c) => c.externalId), ["c1"]);
  assert.equal(out[0].platform, "facebook");
  assert.equal(out[0].kind, "comentario");
  assert.equal(out[0].authorName, "Pedro Neves");
  assert.deepEqual(out[0].postContext, { id: "111_9", text: "Menu de Ano Novo: começamos 2027 com…", permalink: "https://www.facebook.com/111/posts/9", date: "2026-12-28T10:00:00+0000" });
});

test("Instagram: tira os da própria conta e os já respondidos; autor com @", () => {
  const media = { id: "m1", caption: "Menu de Ano Novo", timestamp: "2026-12-28T10:00:00+0000", permalink: "https://www.instagram.com/p/abc/", comments_count: 4 };
  const comments = [
    { id: "i1", text: "Isto é só no dia 31? 😍", username: "rita.sousa", timestamp: "2026-12-29T09:00:00+0000" },
    { id: "i2", text: "Obrigado!", username: "opatio" }, // a própria conta
    { id: "i3", text: "Já tem resposta", username: "joana", replies: { data: [{ username: "OPatio" }] } },
    { id: "i4", text: "", username: "x" },
  ];
  const out = mapInstagramComments(media, comments, { id: "ig1", username: "opatio" });
  assert.deepEqual(out.map((c) => c.externalId), ["i1"]);
  assert.equal(out[0].platform, "instagram");
  assert.equal(out[0].authorName, "@rita.sousa");
  assert.equal(out[0].postContext.permalink, "https://www.instagram.com/p/abc/");
});

test("pede as permissões do Instagram pela mesma ligação do Facebook", () => {
  for (const p of ["instagram_basic", "instagram_manage_comments", "pages_read_user_content", "pages_manage_engagement"]) assert.ok(FACEBOOK_SCOPES.includes(p), p);
});

test("comentários do Instagram publicam-se pela API e podem ser retirados", () => {
  assert.equal(publishModeFor("instagram", "17870913679156914"), "instagram");
  assert.equal(publishModeFor("instagram", "manual:3"), "assisted"); // adicionado à mão: continua assistido
  assert.equal(plataformaParaRetirar({ platform: "instagram", external_id: "1787", is_published: true, response_id: 5 }), "instagram");
});

test("o servidor responde ao comentário do Instagram em /replies e guarda o id para retirar", () => {
  const svc = readFileSync(new URL("../server/services/facebook-reviews-service.ts", import.meta.url), "utf8");
  assert.match(svc, /graph<\{ id: string \}>\(`\/\$\{commentId\}\/replies`/);
  const inbox = readFileSync(new URL("../server/routes/inbox.ts", import.meta.url), "utf8");
  assert.match(inbox, /instagramReplyId: await FacebookReviewsService\.replyInstagram/); // a correr de verdade em google-publicar.test.ts
  assert.match(inbox, /AND r\.kind = \$\{kindFilter\}/);
});

test("a IA sabe que é um comentário, não uma avaliação", () => {
  assert.match(COMMENT_INSTRUCTION, /não uma avaliação/);
  const routes = readFileSync(new URL("../server/routes.ts", import.meta.url), "utf8");
  assert.match(routes, /reviewIsComment \? \[COMMENT_INSTRUCTION/);
});

test("mensagens novas têm EN e ES", () => {
  for (const m of ["Não foi possível publicar no Instagram. Tente outra vez.", "Não foi possível retirar a resposta do Instagram. Tente outra vez.", "Não foi possível encontrar a resposta publicada no Instagram."]) {
    assert.ok(MESSAGES[m], m);
  }
});

test("migração: kind com os dois valores e a publicação do comentário", () => {
  const sql = readFileSync(new URL("../migrations/20261221_02_review_comments.sql", import.meta.url), "utf8");
  assert.match(sql, /ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'avaliacao'/);
  assert.match(sql, /CHECK \(kind IN \('avaliacao', 'comentario'\)\)/);
  assert.match(sql, /ADD COLUMN IF NOT EXISTS post_context jsonb/);
});

test("comentários fora das contagens de avaliações, da notificação e da automação (revisão do #192)", async () => {
  const { CLAIM_NEW_REVIEWS_SQL } = await import("../server/services/push-logic.ts");
  assert.match(CLAIM_NEW_REVIEWS_SQL, /r\.kind = 'avaliacao'/); // a notificação diz «N novas avaliações»
  const fontes: Array<[string, RegExp]> = [
    ["../server/services/automation-service.ts", /r\.automation_checked_at IS NULL\s+AND r\.kind = 'avaliacao'/],
    ["../server/services/weekly-report.ts", /AND r\.kind = 'avaliacao'/],
    ["../server/routes/analytics.ts", /eq\(reviews\.kind, "avaliacao"\)/],
    ["../server/sofia/tools.ts", /const PENDING = sql`r\.kind = 'avaliacao' AND/],
  ];
  for (const [f, re] of fontes) assert.match(readFileSync(new URL(f, import.meta.url), "utf8"), re, f);
});

test("app: comentários sem estrelas, com a publicação", () => {
  const lista = readFileSync(new URL("../mobile/src/app/(app)/index.tsx", import.meta.url), "utf8");
  assert.match(lista, /item\.kind === 'comentario' \? null : <Text[^>]*>\{e\.visivel\}/);
  const detalhe = readFileSync(new URL("../mobile/src/app/review/[id].tsx", import.meta.url), "utf8");
  assert.match(detalhe, /item\.post_context\?\.permalink/);
});

test("taxa de resposta só com avaliações respondidas, nunca acima de 100 %", () => {
  const src = readFileSync(new URL("../server/routes/analytics.ts", import.meta.url), "utf8");
  assert.match(src, /Math\.min\(100, \(answered\.size \/ totalReviewsReceived\) \* 100\)/);
});
