// Vídeo com IA: o SQL corrido num Postgres real (PGlite), não só lido.
// Sem a correção (um vídeo contava 1 geração, como uma linha qualquer), um cliente do Profissional
// fazia 60 vídeos com as 60 gerações do mês em vez de 12; e dois pedidos ao mesmo tempo pediam
// duas extensões (pagas) do mesmo vídeo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { ADVANCE_VIDEO_SQL, MONTH_USAGE_SQL } from "../server/services/social-video-logic.ts";
import { VIDEO_LIMITS } from "../shared/social-video.ts";

async function setup() {
  const db = new PGlite();
  await db.exec(`CREATE TABLE social_generations (id serial primary key, user_id int, kind text, result jsonb, created_at timestamptz default now());`);
  const add = (kind: string, result: object = {}, user = 1, createdAt = "now()") =>
    db.query(`INSERT INTO social_generations (user_id, kind, result, created_at) VALUES ($1, $2, $3::jsonb, ${createdAt})`, [user, kind, JSON.stringify(result)]);
  const usage = async (user = 1) => (await db.query(MONTH_USAGE_SQL, [user, new Date(Date.now() - 86_400_000)])).rows[0] as any;
  return { db, add, usage };
}

test("um vídeo conta 5 gerações; falhado não conta; tendências não contam", async () => {
  const { add, usage } = await setup();
  await add("drafts");
  await add("image");
  await add("trends");
  await add("video", { status: "part1" });
  await add("video", { status: "done" });
  await add("video", { status: "failed" });
  const u = await usage();
  assert.equal(u.used, 2 + 2 * VIDEO_LIMITS.cost);
  assert.equal(u.videos, 2, "o vídeo falhado não conta para os vídeos do mês");
});

test("só conta esta conta e este mês", async () => {
  const { add, usage } = await setup();
  await add("video", { status: "done" }, 2);
  await add("video", { status: "done" }, 1, "now() - interval '40 days'");
  const u = await usage();
  assert.equal(u.used, 0);
  assert.equal(u.videos, 0);
});

test("avançar o estado: só um pedido ganha; outra conta e outro estado não mexem", async () => {
  const { db, add } = await setup();
  await add("video", { status: "part1", op1: "a" });
  const advance = (from: string, patch: object, user = 1) =>
    db.query(ADVANCE_VIDEO_SQL, [1, user, from, JSON.stringify(patch)]).then((r) => r.rows.length);
  assert.equal(await advance("part1", { status: "extending" }, 2), 0, "outra conta");
  const both = await Promise.all([advance("part1", { status: "extending" }), advance("part1", { status: "extending" })]);
  assert.deepEqual(both.sort(), [0, 1], "só uma extensão é pedida");
  assert.equal(await advance("part1", { status: "failed" }), 0, "já não está em part1");
  const r = ((await db.query("SELECT result FROM social_generations WHERE id = 1")).rows[0] as any).result;
  assert.equal(r.status, "extending");
  assert.equal(r.op1, "a", "os outros campos ficam");
});

test("revisor #137: um vídeo parado há mais de 1 hora deixa de contar, mesmo sem ninguém abrir o ecrã", async () => {
  const { add, usage } = await setup();
  await add("video", { status: "part1" }, 1, "now() - interval '2 hours'");
  await add("video", { status: "done" }, 1, "now() - interval '2 hours'");
  await add("video", { status: "part2" }, 1, "now() - interval '10 minutes'");
  const u = await usage();
  assert.equal(u.used, 2 * VIDEO_LIMITS.cost, "o pronto e o que está a ser feito agora");
  assert.equal(u.videos, 2);
});
