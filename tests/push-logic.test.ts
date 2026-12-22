// RJ-11.4: notificações de novas avaliações (mensagens, tokens e a consulta real em Postgres/PGlite).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { isExpoPushToken, buildNewReviewMessages, chunk, deadTokens, pushLang, CLAIM_NEW_REVIEWS_SQL } from "../server/services/push-logic.ts";

test("só aceita tokens do Expo", () => {
  assert.equal(isExpoPushToken("ExponentPushToken[abc-DEF_123]"), true);
  assert.equal(isExpoPushToken("ExpoPushToken[xyz]"), true);
  assert.equal(isExpoPushToken("https://evil.example"), false);
  assert.equal(isExpoPushToken("ExponentPushToken[]"), false);
  assert.equal(isExpoPushToken(123), false);
});

test("uma avaliação: nome do cliente e estrelas; várias: o número", () => {
  const tokens = new Map([[1, [{ token: "ExponentPushToken[a]", lang: "pt" as const }, { token: "ExponentPushToken[b]", lang: "pt" as const }]], [2, [{ token: "ExponentPushToken[c]", lang: "pt" as const }]]]);
  const msgs = buildNewReviewMessages([
    { userId: 1, count: 1, reviewId: 9, author: "Ana", rating: 5, establishment: "O Pátio" },
    { userId: 2, count: 3, reviewId: 12, author: "Rui", rating: 2, establishment: null },
    { userId: 3, count: 2, reviewId: 13, author: null, rating: null, establishment: null },
  ], tokens);
  assert.equal(msgs.length, 3, "dois telemóveis da conta 1, um da conta 2, nenhum da 3");
  assert.equal(msgs[0].title, "Nova avaliação");
  assert.match(msgs[0].body, /Ana deixou uma avaliação \(5★\) · O Pátio/);
  assert.deepEqual(msgs[0].data, { screen: "inbox", reviewId: 9 });
  assert.equal(msgs[2].title, "3 novas avaliações");
  assert.equal(msgs[2].channelId, "avaliacoes");
});

test("lotes de 100 e tokens de apps desinstaladas", () => {
  assert.deepEqual(chunk([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  const msgs = [{ to: "ExponentPushToken[a]" }, { to: "ExponentPushToken[b]" }] as any;
  assert.deepEqual(deadTokens(msgs, [{ status: "ok" }, { status: "error", details: { error: "DeviceNotRegistered" } }]), ["ExponentPushToken[b]"]);
});

test("consulta real: só avaliações novas, por responder, de contas com telemóvel, e cada uma só uma vez", async () => {
  const pg = new PGlite();
  await pg.exec(`
    CREATE TABLE users (id serial PRIMARY KEY);
    CREATE TABLE establishments (id serial PRIMARY KEY, user_id integer NOT NULL, name text);
    CREATE TABLE reviews (id serial PRIMARY KEY, establishment_id integer, external_id text DEFAULT 'do-google', author_name text, rating integer,
      external_response_text text, review_date timestamp, created_at timestamp NOT NULL DEFAULT now());
    CREATE TABLE responses (id serial PRIMARY KEY, review_id integer, is_published boolean DEFAULT false);
    INSERT INTO users DEFAULT VALUES; INSERT INTO users DEFAULT VALUES;
    INSERT INTO establishments (user_id, name) VALUES (1, 'O Pátio'), (2, 'Casa B');
  `);
  await pg.exec(readFileSync(new URL("../migrations/20261130_04_push_tokens.sql", import.meta.url), "utf8"));
  // RJ-16.2: a migração real acrescenta kind (avaliacao | comentario); comentários não contam como avaliações.
  await pg.exec(readFileSync(new URL("../migrations/20261221_02_review_comments.sql", import.meta.url), "utf8"));
  await pg.exec(readFileSync(new URL("../migrations/20261222_04_aviso_por_avaliacao.sql", import.meta.url), "utf8"));
  await pg.exec(`
    INSERT INTO push_tokens (user_id, token) VALUES (1, 'ExponentPushToken[a]');
    INSERT INTO reviews (establishment_id, author_name, rating, created_at) VALUES (1, 'Antiga', 3, now() - interval '4 days');
    INSERT INTO reviews (establishment_id, author_name, rating) VALUES (1, 'Ana', 5);
    INSERT INTO reviews (establishment_id, author_name, rating, external_response_text) VALUES (1, 'Já respondida', 4, 'Obrigado');
    INSERT INTO reviews (establishment_id, author_name, rating) VALUES (1, 'Publicada pela app', 4);
    INSERT INTO responses (review_id, is_published) VALUES (4, true);
    INSERT INTO reviews (establishment_id, author_name, rating) VALUES (2, 'Sem telemóvel', 1);
    INSERT INTO reviews (establishment_id, author_name, rating, kind) VALUES (1, '@comentario', NULL, 'comentario');
    INSERT INTO reviews (establishment_id, author_name, rating, review_date) VALUES (1, 'De 2024, na primeira importação', 5, '2024-05-01');
    INSERT INTO reviews (establishment_id, author_name, rating, external_id) VALUES (1, 'Escrita à mão', 5, 'manual:1');
  `);
  const { rows } = await pg.query<any>(CLAIM_NEW_REVIEWS_SQL);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].userId, 1);
  assert.equal(rows[0].count, 1);
  assert.equal(rows[0].author, "Ana");
  assert.equal(rows[0].establishment, "O Pátio");
  assert.deepEqual(rows[0].reviewIds, [2]);
  assert.deepEqual((await pg.query<any>(CLAIM_NEW_REVIEWS_SQL)).rows, [], "na passagem seguinte já não avisa");
});

test("cada telemóvel recebe a notificação na sua língua", () => {
  const tokens = new Map([[1, [
    { token: "ExponentPushToken[pt]", lang: "pt" as const },
    { token: "ExponentPushToken[en]", lang: "en" as const },
    { token: "ExponentPushToken[es]", lang: "es" as const },
  ]]]);
  const one = buildNewReviewMessages([{ userId: 1, count: 1, reviewId: 9, author: null, rating: 5, establishment: "O Pátio" }], tokens);
  assert.deepEqual(one.map((m) => m.title), ["Nova avaliação", "New review", "Nueva reseña"]);
  assert.equal(one[1].body, "A customer left a review (5★) · O Pátio. Tap to reply.");
  assert.equal(one[2].body, "Un cliente ha dejado una reseña (5★) · O Pátio. Toque para responder.");
  const many = buildNewReviewMessages([{ userId: 1, count: 4, reviewId: 9, author: "Ana", rating: 5, establishment: null }], tokens);
  assert.deepEqual(many.map((m) => m.title), ["4 novas avaliações", "4 new reviews", "4 reseñas nuevas"]);
  assert.equal(pushLang("fr"), "pt");
  assert.equal(pushLang(undefined), "pt");
});

test("a língua fica guardada com o token; a app envia-a ao ligar e ao abrir", async () => {
  const pg = new PGlite();
  await pg.exec("CREATE TABLE users (id serial PRIMARY KEY); INSERT INTO users DEFAULT VALUES;");
  await pg.exec(readFileSync(new URL("../migrations/20261130_04_push_tokens.sql", import.meta.url), "utf8"));
  await pg.exec("INSERT INTO push_tokens (user_id, token) VALUES (1, 'ExponentPushToken[antigo]');");
  await pg.exec(readFileSync(new URL("../migrations/20261201_01_push_tokens_lang.sql", import.meta.url), "utf8"));
  const { rows } = await pg.query<any>("SELECT lang FROM push_tokens");
  assert.equal(rows[0].lang, "pt", "os tokens que já existiam ficam em português");
  const app = readFileSync(new URL("../mobile/src/lib/push.ts", import.meta.url), "utf8");
  assert.match(app, /lang: linguaAtual\(\)/);
  assert.match(readFileSync(new URL("../mobile/src/app/(app)/_layout.tsx", import.meta.url), "utf8"), /atualizarLinguaNotificacoes\(api\)/);
  assert.match(readFileSync(new URL("../server/routes/push.ts", import.meta.url), "utf8"), /pushLang\(req\.body\?\.lang\)/);
});

test("app: retirar o token espera pelo registo feito ao abrir (o POST não chega depois do DELETE)", async () => {
  const { criarFila } = await import("../mobile/src/lib/push-fila.ts");
  const emFila = criarFila();
  const servidor: string[] = [];
  let guardado: string | null = "ExponentPushToken[a]";
  const pedido = (metodo: string, ms: number) => new Promise<void>((r) => setTimeout(() => { servidor.push(metodo); r(); }, ms));
  // Ao abrir: lê o token e envia um POST lento. Logo a seguir a pessoa desliga (DELETE rápido).
  const abrir = emFila(async () => { if (guardado) await pedido("POST", 30); });
  const desligar = emFila(async () => { if (guardado) { await pedido("DELETE", 1); guardado = null; } });
  await Promise.all([abrir, desligar]);
  assert.deepEqual(servidor, ["POST", "DELETE"]);
  // Um erro numa operação não bloqueia as seguintes.
  await emFila(async () => { throw new Error("rede"); }).catch(() => undefined);
  assert.equal(await emFila(async () => "ok"), "ok");
  const app = readFileSync(new URL("../mobile/src/lib/push.ts", import.meta.url), "utf8");
  assert.equal((app.match(/return emFila\(async/g) || []).length, 2, "atualizar e desligar passam pela fila");
  assert.match(app, /await emFila\(async \(\) => \{\n\s+await registar/);
});
