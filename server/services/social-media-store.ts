// Redes sociais · fotos e vídeos: armazenamento no Google Cloud Storage (Social PR 1).
//
// Porquê o Google Cloud e não o Vercel Blob (Luís, 07/12/2026): no plano Hobby o Vercel Blob
// bloqueia quando passa o limite gratuito e só volta 30 dias depois (regra 3: sem serviços que
// se desligam). O Google Cloud é pós-pago, com orçamento só de alertas, e o Gemini lê os vídeos
// diretamente do armazenamento (gs://), sem passarem pela Vercel.
//
// O browser envia o ficheiro diretamente para o Google (sessão de envio «resumable»): a Vercel não
// recebe o ficheiro e não esbarra no limite de 4,5 MB por pedido. A conta de serviço é a mesma da IA
// (GOOGLE_SERVICE_ACCOUNT_JSON). Bucket: SOCIAL_MEDIA_BUCKET. Ver docs/SOCIAL-FOTOS-VIDEOS.md.
import { createHash, createSign } from "node:crypto";
import { parseServiceAccount } from "./genai-config.js";
import { MEDIA_LIMITS } from "../../shared/social-media.js";

const API = "https://storage.googleapis.com";

export function mediaBucket(env: Record<string, string | undefined> = process.env): string | null {
  const b = String(env.SOCIAL_MEDIA_BUCKET || "").trim();
  return /^[a-z0-9][a-z0-9._-]{1,220}[a-z0-9]$/.test(b) ? b : null;
}

/** Sítios de onde o browser pode enviar e ler (CORS do bucket). */
export function allowedOrigins(env: Record<string, string | undefined> = process.env): string[] {
  const extra = String(env.SOCIAL_MEDIA_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
  const list = ["https://www.responderja.pt", "https://responderja.pt", ...extra];
  if (env.NODE_ENV !== "production") list.push("http://localhost:5000", "http://localhost:5173");
  return Array.from(new Set(list));
}

/** Configuração do bucket: CORS para o envio direto e apagar ao fim de 30 dias. */
export function bucketPolicy(origins: string[]) {
  return {
    cors: [{
      origin: origins,
      method: ["PUT", "GET", "HEAD"],
      responseHeader: ["Content-Type", "Content-Range", "Content-Length", "Range", "x-goog-resumable"],
      maxAgeSeconds: 3600,
    }],
    lifecycle: { rule: [{ action: { type: "Delete" }, condition: { age: MEDIA_LIMITS.retentionDays } }] },
  };
}

let creds: { client_email: string; private_key: string } | null = null;
const cachedTokens = new Map<string, { value: string; expiresAt: number }>();

function credentials() {
  if (creds) return creds;
  const parsed = parseServiceAccount(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
  if (!parsed) return null;
  creds = { client_email: parsed.client_email, private_key: parsed.private_key };
  return creds;
}

export function isMediaStoreConfigured(): boolean {
  return !!mediaBucket() && !!credentials();
}

// Envios e leituras: só read_write. A configuração do bucket (CORS e regra dos 30 dias, buckets.patch)
// exige full_control; com read_write a Google responde 403 «Provided scope(s) are not authorized»
// mesmo com o papel «Administrador do Storage» (1.º envio em produção, 10/12/2026).
const STORAGE_SCOPE = "https://www.googleapis.com/auth/devstorage.read_write";
const STORAGE_ADMIN_SCOPE = "https://www.googleapis.com/auth/devstorage.full_control";

/**
 * Pedido de acesso da conta de serviço (JWT RS256, fluxo «service account» da Google). Sem
 * bibliotecas: o google-auth-library foi retirado a 26/11/2026 (docs/DEPENDENCIAS.md).
 */
export function serviceAccountAssertion(input: { clientEmail: string; privateKey: string; scope: string; now?: number }): string {
  const iat = Math.floor((input.now ?? Date.now()) / 1000);
  const b64 = (v: object) => Buffer.from(JSON.stringify(v)).toString("base64url");
  const unsigned = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({ iss: input.clientEmail, scope: input.scope, aud: "https://oauth2.googleapis.com/token", iat, exp: iat + 3600 })}`;
  return `${unsigned}.${createSign("RSA-SHA256").update(unsigned).sign(input.privateKey, "base64url")}`;
}

async function token(scope: string = STORAGE_SCOPE): Promise<string> {
  const cached = cachedTokens.get(scope);
  if (cached && cached.expiresAt > Date.now() + 60_000) return cached.value;
  const c = credentials();
  if (!c) throw new Error("Armazenamento não configurado (GOOGLE_SERVICE_ACCOUNT_JSON).");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: serviceAccountAssertion({ clientEmail: c.client_email, privateKey: c.private_key, scope }),
    }),
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) throw new Error(`Sem acesso ao Google Cloud Storage (${res.status}).`);
  const fresh = { value: String(data.access_token), expiresAt: Date.now() + Number(data.expires_in || 3600) * 1000 };
  cachedTokens.set(scope, fresh);
  return fresh.value;
}

let policyApplied: Promise<void> | null = null;

/**
 * Erro da configuração do bucket, com o que é preciso para o resolver: a conta que a app usa,
 * o bucket e a mensagem da Google (nada disto é secreto). Sem isto, o 1.º teste em produção
 * (09/12/2026) deu 403 e não se sabia se era a conta, o bucket ou o papel.
 */
export function bucketPolicyError(input: { status: number; googleMessage?: unknown; clientEmail?: unknown; bucket: string }): string {
  const google = typeof input.googleMessage === "string" ? input.googleMessage.replace(/\s+/g, " ").slice(0, 300) : "";
  return [
    `Configuração do bucket falhou (${input.status}). A conta de serviço precisa da função «Administrador do Storage» neste bucket.`,
    `Conta: ${typeof input.clientEmail === "string" && input.clientEmail ? input.clientEmail : "?"}`,
    `Bucket: ${input.bucket}`,
    ...(google ? [`Google: ${google}`] : []),
  ].join(" · ");
}

/** Aplica o CORS e a regra dos 30 dias uma vez por arranque (idempotente). */
export function ensureBucketPolicy(): Promise<void> {
  policyApplied ??= (async () => {
    const bucket = mediaBucket();
    if (!bucket) throw new Error("Falta SOCIAL_MEDIA_BUCKET.");
    const res = await fetch(`${API}/storage/v1/b/${encodeURIComponent(bucket)}?fields=name`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${await token(STORAGE_ADMIN_SCOPE)}`, "Content-Type": "application/json" },
      body: JSON.stringify(bucketPolicy(allowedOrigins())),
    });
    if (!res.ok) {
      const body: any = await res.json().catch(() => ({}));
      throw new Error(bucketPolicyError({ status: res.status, googleMessage: body?.error?.message, clientEmail: credentials()?.client_email, bucket }));
    }
  })().catch((error) => {
    policyApplied = null;
    throw error;
  });
  return policyApplied;
}

/** Cria a sessão de envio. O browser faz PUT do ficheiro inteiro para o endereço devolvido. */
export async function createUploadSession(input: { objectName: string; contentType: string; size: number; origin: string }): Promise<string> {
  const bucket = mediaBucket();
  if (!bucket) throw new Error("Falta SOCIAL_MEDIA_BUCKET.");
  await ensureBucketPolicy();
  const res = await fetch(`${API}/upload/storage/v1/b/${encodeURIComponent(bucket)}/o?uploadType=resumable&name=${encodeURIComponent(input.objectName)}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${await token()}`,
      "Content-Type": "application/json; charset=UTF-8",
      "X-Upload-Content-Type": input.contentType,
      "X-Upload-Content-Length": String(input.size),
      // A sessão só aceita o PUT vindo deste sítio (CORS).
      Origin: input.origin,
    },
    body: JSON.stringify({ name: input.objectName, contentType: input.contentType }),
  });
  const location = res.headers.get("location");
  if (!res.ok || !location) throw new Error(`Não foi possível preparar o envio (${res.status}).`);
  return location;
}

/** Tamanho e tipo do objeto enviado, ou null se ainda não existir (envio incompleto). */
export async function objectMeta(objectName: string): Promise<{ size: number; contentType: string } | null> {
  const bucket = mediaBucket();
  if (!bucket) return null;
  const res = await fetch(`${API}/storage/v1/b/${encodeURIComponent(bucket)}/o/${encodeURIComponent(objectName)}?fields=size,contentType`, {
    headers: { Authorization: `Bearer ${await token()}` },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Não foi possível confirmar o ficheiro (${res.status}).`);
  const data: any = await res.json();
  return { size: Number(data.size), contentType: String(data.contentType || "") };
}

export const gsUri = (objectName: string) => `gs://${mediaBucket()}/${objectName}`;

// ---- Endereço de leitura assinado (V4) ------------------------------------------------------

const encodePath = (s: string) => s.split("/").map((p) => encodeURIComponent(p)).join("/");
const rfc3986 = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
const isoBasic = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

/**
 * Endereço temporário para o browser ler um objeto privado (GET), assinado com a chave da conta de
 * serviço (assinatura V4 da Google). Sem pedidos à rede.
 */
export function signedReadUrl(input: { bucket: string; objectName: string; clientEmail: string; privateKey: string; expiresSeconds: number; now?: Date }): string {
  const now = input.now ?? new Date();
  const timestamp = isoBasic(now);
  const date = timestamp.slice(0, 8);
  const scope = `${date}/auto/storage/goog4_request`;
  const host = "storage.googleapis.com";
  const path = `/${input.bucket}/${encodePath(input.objectName)}`;
  const params: Record<string, string> = {
    "X-Goog-Algorithm": "GOOG4-RSA-SHA256",
    "X-Goog-Credential": `${input.clientEmail}/${scope}`,
    "X-Goog-Date": timestamp,
    "X-Goog-Expires": String(Math.min(Math.max(1, Math.floor(input.expiresSeconds)), 604800)),
    "X-Goog-SignedHeaders": "host",
  };
  const query = Object.keys(params).sort().map((k) => `${rfc3986(k)}=${rfc3986(params[k])}`).join("&");
  const canonicalRequest = ["GET", path, query, `host:${host}\n`, "host", "UNSIGNED-PAYLOAD"].join("\n");
  const stringToSign = ["GOOG4-RSA-SHA256", timestamp, scope, createHash("sha256").update(canonicalRequest).digest("hex")].join("\n");
  const signature = createSign("RSA-SHA256").update(stringToSign).sign(input.privateKey, "hex");
  return `https://${host}${path}?${query}&X-Goog-Signature=${signature}`;
}

export function readUrlFor(objectName: string, expiresSeconds = 900): string {
  const bucket = mediaBucket();
  const c = credentials();
  if (!bucket || !c) throw new Error("Armazenamento não configurado.");
  return signedReadUrl({ bucket, objectName, clientEmail: c.client_email, privateKey: c.private_key, expiresSeconds });
}
