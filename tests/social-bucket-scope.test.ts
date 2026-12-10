// Bucket do Social · 10/12/2026: o 1.º envio de foto em produção deu 403 com «Provided scope(s)
// are not authorized». A configuração do bucket (CORS e regra dos 30 dias, buckets.patch) pede o
// âmbito devstorage.full_control; a app pedia só devstorage.read_write. O papel na consola estava certo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
process.env.GOOGLE_SERVICE_ACCOUNT_JSON = JSON.stringify({
  client_email: "sa@proj.iam.gserviceaccount.com",
  private_key: privateKey.export({ type: "pkcs8", format: "pem" }),
});
process.env.SOCIAL_MEDIA_BUCKET = "rj-teste";

const FULL = "https://www.googleapis.com/auth/devstorage.full_control";
const RW = "https://www.googleapis.com/auth/devstorage.read_write";

test("configurar o bucket usa full_control; criar a sessão de envio continua com read_write", async () => {
  const { ensureBucketPolicy, createUploadSession } = await import("../server/services/social-media-store.ts");
  const tokenScopes = new Map<string, string>(); // token → âmbito pedido
  const calls: { url: string; method: string; scope?: string }[] = [];
  let n = 0;
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (input: any, init: any = {}) => {
    const url = String(input);
    if (url.startsWith("https://oauth2.googleapis.com/token")) {
      const assertion = new URLSearchParams(String(init.body)).get("assertion") || "";
      const scope = JSON.parse(Buffer.from(assertion.split(".")[1], "base64url").toString()).scope;
      const value = `tok${++n}`;
      tokenScopes.set(value, scope);
      return new Response(JSON.stringify({ access_token: value, expires_in: 3600 }), { status: 200 });
    }
    const auth = String(init.headers?.Authorization || "").replace("Bearer ", "");
    calls.push({ url, method: init.method || "GET", scope: tokenScopes.get(auth) });
    if (url.includes("uploadType=resumable")) return new Response("", { status: 200, headers: { Location: "https://upload.example/s" } });
    return new Response("{}", { status: 200 });
  }) as any;
  try {
    await ensureBucketPolicy();
    await createUploadSession({ objectName: "u/1/a.jpg", contentType: "image/jpeg", size: 10, origin: "https://www.responderja.pt" }).catch(() => {});
  } finally {
    globalThis.fetch = realFetch;
  }
  const patch = calls.find((c) => c.method === "PATCH");
  assert.equal(patch?.scope, FULL, "a configuração do bucket tem de usar full_control");
  const upload = calls.find((c) => c.url.includes("uploadType=resumable"));
  assert.equal(upload?.scope, RW, "o envio continua só com read_write");
});
