// Bucket do Social: o erro de configuração diz que conta, que bucket e o que a Google respondeu.
// 1.º teste em produção (09/12/2026): 403 sem mais nada, com o papel certo dado na consola.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bucketPolicyError } from "../server/services/social-media-store.ts";

test("o erro leva a conta, o bucket e a mensagem da Google", () => {
  const m = bucketPolicyError({ status: 403, googleMessage: "x@p.iam.gserviceaccount.com does not have storage.buckets.update access", clientEmail: "x@p.iam.gserviceaccount.com", bucket: "rj-social" });
  assert.match(m, /\(403\)/);
  assert.match(m, /Conta: x@p\.iam\.gserviceaccount\.com/);
  assert.match(m, /Bucket: rj-social/);
  assert.match(m, /Google: x@p.* storage\.buckets\.update/);
  assert.doesNotMatch(bucketPolicyError({ status: 404, bucket: "b" }), /Google:/);
});

test("o erro com a conta fica no servidor: o cliente recebe a mensagem simples", () => {
  const src = readFileSync(new URL("../server/routes/social.ts", import.meta.url), "utf8");
  const route = src.slice(src.indexOf('"/media/upload-url"'), src.indexOf('"/media/upload-url"') + 2500);
  assert.match(route, /console\.error\("\[social\] upload-url falhou:/);
  assert.doesNotMatch(route, /message: error\?\.message/);
});
