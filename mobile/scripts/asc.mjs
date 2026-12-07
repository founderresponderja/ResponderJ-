// Ligação ao App Store Connect (API da Apple) para o envio automático para o TestFlight.
// Usado pelo workflow ".github/workflows/ios-testflight.yml"; não faz parte da app.
//
// O que faz quando corre no workflow:
//   1. cria um token (JWT ES256) com a chave «Expo EAS» que está nos segredos do GitHub;
//   2. procura a app com o identificador pt.responderja.app e obtém o número dela (ascAppId);
//   3. escreve no eas.json (só na cópia do workflow, nunca no repositório) o perfil de envio.
import { createPrivateKey, sign } from "node:crypto";
import { readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const ASC_API = "https://api.appstoreconnect.apple.com/v1";

const base64url = (value) => Buffer.from(value).toString("base64url");

/** Token de 20 minutos (o máximo que a Apple aceita) assinado com ES256. */
export function createAscToken({ keyId, issuerId, privateKey, now = Date.now() }) {
  if (!keyId || !issuerId || !privateKey) throw new Error("Faltam ASC_KEY_ID, ASC_ISSUER_ID ou ASC_API_KEY_P8.");
  const iat = Math.floor(now / 1000);
  const header = base64url(JSON.stringify({ alg: "ES256", kid: keyId, typ: "JWT" }));
  const payload = base64url(JSON.stringify({ iss: issuerId, iat, exp: iat + 20 * 60, aud: "appstoreconnect-v1" }));
  const unsigned = `${header}.${payload}`;
  // A Apple só aceita a assinatura em bruto (r||s, 64 bytes); a predefinição do Node (DER) é recusada.
  const signature = sign("sha256", Buffer.from(unsigned), {
    key: createPrivateKey(privateKey),
    dsaEncoding: "ieee-p1363",
  });
  return `${unsigned}.${signature.toString("base64url")}`;
}

/** Número da app no App Store Connect para o identificador dado, ou null se ainda não existir. */
export async function findAppIdByBundleId({ token, bundleId, fetchImpl = fetch }) {
  const url = `${ASC_API}/apps?filter[bundleId]=${encodeURIComponent(bundleId)}&fields[apps]=bundleId&limit=200`;
  const res = await fetchImpl(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) {
    throw new Error(`A Apple respondeu ${res.status} ao procurar a app. Confirme que a chave «Expo EAS» tem a função Admin.`);
  }
  const body = await res.json();
  // O filtro da Apple também devolve identificadores que começam pelo mesmo texto: exigir igualdade exata.
  const app = (body.data ?? []).find((item) => item?.attributes?.bundleId === bundleId);
  return app ? String(app.id) : null;
}

/** Devolve uma cópia do eas.json com o perfil de envio iOS preenchido (não altera o original). */
export function withIosSubmitProfile(easJson, { ascAppId, ascApiKeyPath, ascApiKeyId, ascApiKeyIssuerId }, profile = "production") {
  const copy = structuredClone(easJson);
  copy.submit ??= {};
  copy.submit[profile] ??= {};
  copy.submit[profile].ios = { ...(copy.submit[profile].ios ?? {}), ascAppId, ascApiKeyPath, ascApiKeyId, ascApiKeyIssuerId };
  return copy;
}

async function main() {
  const env = process.env;
  const bundleId = JSON.parse(readFileSync(new URL("../app.json", import.meta.url), "utf8")).expo.ios.bundleIdentifier;
  const token = createAscToken({
    keyId: env.EXPO_ASC_KEY_ID,
    issuerId: env.EXPO_ASC_ISSUER_ID,
    privateKey: readFileSync(env.EXPO_ASC_API_KEY_PATH, "utf8"),
  });
  const ascAppId = await findAppIdByBundleId({ token, bundleId });
  if (!ascAppId) {
    const msg = `A app ${bundleId} ainda não existe no App Store Connect. Crie-a em https://appstoreconnect.apple.com/apps (botão «+» → «Nova app», ID do pacote ${bundleId}) e volte a correr este workflow.`;
    if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, `### ⚠️ Falta criar a app\n\n${msg}\n`);
    console.error(msg);
    process.exit(2);
  }
  const easPath = new URL("../eas.json", import.meta.url);
  const easJson = JSON.parse(readFileSync(easPath, "utf8"));
  writeFileSync(easPath, JSON.stringify(withIosSubmitProfile(easJson, {
    ascAppId,
    ascApiKeyPath: env.EXPO_ASC_API_KEY_PATH,
    ascApiKeyId: env.EXPO_ASC_KEY_ID,
    ascApiKeyIssuerId: env.EXPO_ASC_ISSUER_ID,
  }), null, 2));
  console.log(`App encontrada no App Store Connect (ascAppId ${ascAppId}).`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
