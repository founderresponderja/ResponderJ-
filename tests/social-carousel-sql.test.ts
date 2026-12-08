// Carrossel: o SQL das imagens corrido num Postgres real (PGlite), não só lido.
// Revisor de PR (#131): quando a IA falhava, a tentativa voltava e «Tentar outra vez» não tinha fim
// (cada clique é uma chamada paga ao modelo de imagem). Agora há um teto por carrossel que não volta.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { CAROUSEL_LIMITS, GIVE_BACK_ATTEMPT_SQL, RESERVE_IMAGE_SQL, SET_IMAGE_SQL, carouselCallCap } from "../server/services/social-carousel-logic.ts";

async function setup(slides = 2) {
  const db = new PGlite();
  await db.exec(`CREATE TABLE social_generations (id serial primary key, user_id int, kind text, result jsonb);`);
  const empty = JSON.stringify({ images: Array(slides).fill(null), attempts: Array(slides).fill(0), style: "x" });
  await db.query("INSERT INTO social_generations (user_id, kind, result) VALUES (1, 'carousel', $1::jsonb), (1, 'drafts', '{}'::jsonb)", [empty]);
  const reserve = (index: number, user = 1, id = 1) =>
    db.query(RESERVE_IMAGE_SQL, [id, user, index, CAROUSEL_LIMITS.attemptsPerSlide, carouselCallCap(slides)]).then((r) => r.rows.length > 0);
  const giveBack = (index: number) => db.query(GIVE_BACK_ATTEMPT_SQL, [1, 1, index]);
  const result = async () => ((await db.query("SELECT result FROM social_generations WHERE id = 1")).rows[0] as any).result;
  return { db, reserve, giveBack, result };
}

test("cada imagem: até 3 tentativas; outra conta e outro tipo de geração não reservam", async () => {
  const { reserve } = await setup();
  assert.deepEqual([await reserve(0), await reserve(0), await reserve(0), await reserve(0)], [true, true, true, false]);
  assert.equal(await reserve(1, 2), false, "outra conta");
  assert.equal(await reserve(0, 1, 2), false, "um rascunho não é um carrossel");
});

test("a IA falha sempre: a tentativa volta, mas o carrossel para no teto de chamadas", async () => {
  const { reserve, giveBack, result } = await setup(2);
  let calls = 0;
  while (await reserve(0)) { calls += 1; await giveBack(0); if (calls > 50) break; }
  assert.equal(calls, carouselCallCap(2), "sem teto, este ciclo não acabava");
  const r = await result();
  assert.equal(r.attempts[0], 0);
  assert.equal(r.calls, carouselCallCap(2));
  assert.equal(await reserve(1), false, "o teto vale para o carrossel inteiro");
});

test("gravar a imagem na posição certa", async () => {
  const { db, result } = await setup(3);
  await db.query(SET_IMAGE_SQL, [1, 1, 2, 555]);
  await db.query(SET_IMAGE_SQL, [1, 2, 0, 777]); // outra conta: nada muda
  assert.deepEqual((await result()).images, [null, null, 555]);
});
