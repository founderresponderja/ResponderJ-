// Envio da app iOS para o TestFlight: token da Apple, procura da app e perfil de envio do EAS.
import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, verify } from "node:crypto";
import { readFileSync } from "node:fs";
import { createAscToken, findAppIdByBundleId, withIosSubmitProfile } from "../mobile/scripts/asc.mjs";

const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();

test("token da Apple: ES256 com assinatura em bruto (64 bytes), válido 20 minutos", () => {
  const token = createAscToken({ keyId: "ABC123", issuerId: "issuer-1", privateKey: pem, now: 1_700_000_000_000 });
  const [h, p, s] = token.split(".");
  assert.deepEqual(JSON.parse(Buffer.from(h, "base64url").toString()), { alg: "ES256", kid: "ABC123", typ: "JWT" });
  const payload = JSON.parse(Buffer.from(p, "base64url").toString());
  assert.equal(payload.aud, "appstoreconnect-v1");
  assert.equal(payload.iss, "issuer-1");
  assert.equal(payload.exp - payload.iat, 1200);
  const sig = Buffer.from(s, "base64url");
  assert.equal(sig.length, 64, "a Apple recusa a assinatura em formato DER");
  assert.ok(verify("sha256", Buffer.from(`${h}.${p}`), { key: publicKey, dsaEncoding: "ieee-p1363" }, sig));
});

test("token da Apple: falta de dados dá erro claro", () => {
  assert.throws(() => createAscToken({ keyId: "", issuerId: "x", privateKey: pem }), /ASC_KEY_ID/);
});

test("procura a app pelo identificador exato e devolve null se não existir", async () => {
  let pedido = "";
  const fetchImpl = async (url: string) => {
    pedido = url;
    return new Response(JSON.stringify({ data: [
      { id: "111", attributes: { bundleId: "pt.responderja.app.extra" } },
      { id: "222", attributes: { bundleId: "pt.responderja.app" } },
    ] }));
  };
  assert.equal(await findAppIdByBundleId({ token: "t", bundleId: "pt.responderja.app", fetchImpl }), "222");
  assert.match(pedido, /filter\[bundleId\]=pt\.responderja\.app/);
  const vazio = async () => new Response(JSON.stringify({ data: [] }));
  assert.equal(await findAppIdByBundleId({ token: "t", bundleId: "pt.responderja.app", fetchImpl: vazio }), null);
  const recusado = async () => new Response("{}", { status: 403 });
  await assert.rejects(findAppIdByBundleId({ token: "t", bundleId: "pt.responderja.app", fetchImpl: recusado }), /403/);
});

test("perfil de envio: preenche o iOS sem mexer no resto nem no original", () => {
  const original = JSON.parse(readFileSync(new URL("../mobile/eas.json", import.meta.url), "utf8"));
  const antes = JSON.stringify(original);
  const novo = withIosSubmitProfile(original, { ascAppId: "222", ascApiKeyPath: "/tmp/k.p8", ascApiKeyId: "ABC123", ascApiKeyIssuerId: "issuer-1" });
  assert.deepEqual(novo.submit.production.ios, { ascAppId: "222", ascApiKeyPath: "/tmp/k.p8", ascApiKeyId: "ABC123", ascApiKeyIssuerId: "issuer-1" });
  assert.deepEqual(novo.build, original.build);
  assert.equal(JSON.stringify(original), antes);
});

test("configuração da app: número de compilação inicial e sem pergunta das notificações no CI", () => {
  const app = JSON.parse(readFileSync(new URL("../mobile/app.json", import.meta.url), "utf8")).expo;
  const eas = JSON.parse(readFileSync(new URL("../mobile/eas.json", import.meta.url), "utf8"));
  // Com "appVersionSource": "remote", o EAS recusa a 1.ª compilação se não houver número local.
  assert.equal(app.ios.buildNumber, "1");
  assert.equal(app.android.versionCode, 1);
  assert.equal(eas.cli.appVersionSource, "remote");
  assert.equal(eas.cli.promptToConfigurePushNotifications, false);
});

// Cópia da função do @expo/config-plugins 55 que o EAS CLI usa para calcular o alvo Xcode.
// Corta as letras acentuadas antes de as normalizar: «Responder Já» → «ResponderJ».
const nomeDoAlvoNoEasCli = (name: string) => name.replace(/[\W_]+/g, "").normalize("NFD").replace(/[̀-ͯ]/g, "");

test("nome da app: o EAS CLI e o Expo SDK chegam ao mesmo alvo Xcode, e o acento continua visível", async () => {
  const app = JSON.parse(readFileSync(new URL("../mobile/app.json", import.meta.url), "utf8")).expo;
  // Com acento, o CLI pedia o alvo «ResponderJ» e os servidores do EAS criavam «ResponderJa».
  assert.equal(nomeDoAlvoNoEasCli(app.name), "ResponderJa");
  assert.match(app.name, /^[\x20-\x7e]+$/, "o name tem de ficar sem acentos");
  assert.equal(app.ios.infoPlist.CFBundleDisplayName, "Responder Já");
  assert.ok(app.plugins.includes("./plugins/nome-visivel"));
  const { createRequire } = await import("node:module");
  const plugin = createRequire(import.meta.url)("../mobile/plugins/nome-visivel.js");
  assert.equal(plugin.NOME_VISIVEL, "Responder Já");
});
