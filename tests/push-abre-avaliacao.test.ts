// RJ-11.4: tocar numa notificação de UMA avaliação nova abre essa avaliação na app, mesmo com a
// app fechada (antes abria sempre a Caixa de entrada, e o ecrã da avaliação só funcionava se ela
// já estivesse na memória).
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { destinoDaNotificacao } from "../mobile/src/lib/push-destino.ts";
import { buildNewReviewMessages } from "../server/services/push-logic.ts";

const src = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

describe("destinoDaNotificacao", () => {
  test("uma avaliação: abre essa avaliação", () => {
    assert.equal(destinoDaNotificacao({ screen: "inbox", reviewId: 9 }), "/review/9");
  });
  test("várias avaliações (sem reviewId): Caixa de entrada", () => {
    assert.equal(destinoDaNotificacao({ screen: "inbox" }), "/");
  });
  test("dados estranhos: Caixa de entrada", () => {
    for (const d of [null, undefined, "x", {}, { screen: "inbox", reviewId: "abc" }, { screen: "inbox", reviewId: -1 }, { screen: "inbox", reviewId: 1.5 }, { screen: "outro", reviewId: 9 }]) {
      assert.equal(destinoDaNotificacao(d), "/");
    }
  });
  test("o que o servidor envia chega ao sítio certo", () => {
    const tokens = new Map([[1, [{ token: "ExponentPushToken[a]", lang: "pt" as const }]], [2, [{ token: "ExponentPushToken[b]", lang: "pt" as const }]]]);
    const [uma, varias] = buildNewReviewMessages([
      { userId: 1, count: 1, reviewId: 42, author: "Ana", rating: 5, establishment: null },
      { userId: 2, count: 3, reviewId: 43, author: "Rui", rating: 2, establishment: null },
    ], tokens);
    assert.equal(destinoDaNotificacao(uma.data), "/review/42");
    assert.equal(destinoDaNotificacao(varias.data), "/");
  });
});

describe("ligações na app", () => {
  test("o toque na notificação usa o destino e limpa a última resposta", () => {
    const layout = src("mobile/src/app/(app)/_layout.tsx");
    assert.match(layout, /setDestino\(destinoDaNotificacao\(dados\)\)[\s\S]*if \(!destino \|\| !pronto\) return;[\s\S]*router\.navigate\(destino as Href\)/);
    assert.match(layout, /Notifications\.clearLastNotificationResponse\(\)/);
    assert.doesNotMatch(layout, /const abrir = \(\) => router\.navigate\('\/'\)/);
  });
  test("o ecrã da avaliação vai buscá-la ao servidor quando não está na memória", () => {
    const review = src("mobile/src/app/review/[id].tsx");
    assert.match(review, /api<\{ items: InboxItem\[\] \}>\(`\/inbox\?reviewId=\$\{n\}`\)/);
    assert.match(review, /if \(achado\) \{ setItem\(achado\); setTexto\(achado\.response_text \|\| ''\); \}/);
  });
  test("o servidor aceita ?reviewId= e só procura nos negócios da conta", () => {
    const inbox = src("server/routes/inbox.ts");
    assert.match(inbox, /const reviewIdFilter = Number\(req\.query\.reviewId\)/);
    assert.match(inbox, /WHERE r\.establishment_id IN \(\$\{sql\.join\(estIds/);
  });
});
