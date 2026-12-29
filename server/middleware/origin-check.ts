/**
 * RJ-1.6 — Proteção contra pedidos forjados (CSRF) por verificação de origem.
 *
 * Substitui o antigo sistema de tokens CSRF, que não protegia nada: qualquer
 * pessoa podia pedir um token válido a /api/csrf-token, porque o token não
 * estava ligado ao utilizador. Ao mesmo tempo, bloqueava os ecrãs que não o
 * enviavam (CRM, perfil do negócio, regras de automação, convites de agência).
 *
 * Regra (OWASP "Fetch Metadata" + verificação de Origin):
 *  - Só se aplica a métodos que alteram dados (POST, PUT, PATCH, DELETE).
 *  - Se o navegador enviar Sec-Fetch-Site, só aceita same-origin, same-site ou none.
 *  - Senão, se houver Origin, tem de corresponder ao próprio servidor ou a um domínio permitido.
 *  - Pedidos sem nenhum destes cabeçalhos (Stripe, cron, curl, apps móveis) passam:
 *    não vêm de um navegador, por isso não podem aproveitar os cookies de um utilizador.
 */
import type { Request, Response, NextFunction } from "express";

const STATE_CHANGING = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const ALLOWED_FETCH_SITES = new Set(["same-origin", "same-site", "none"]);

const STATIC_ALLOWED_HOSTS = new Set([
  "www.responderja.pt",
  "responderja.pt",
  "responder-ja.vercel.app",
]);

function extraAllowedHosts(): Set<string> {
  // Nas pré-visualizações de um PR, o endereço é o que a Vercel deu a essa versão.
  const preview = process.env.VERCEL_ENV === "preview" ? `,${process.env.VERCEL_URL || ""},${process.env.VERCEL_BRANCH_URL || ""}` : "";
  const raw = (process.env.ALLOWED_ORIGINS || "") + preview;
  const hosts = raw
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean)
    .map((value) => {
      try {
        return new URL(value).host;
      } catch {
        return value;
      }
    });
  return new Set(hosts);
}

function requestHost(req: Request): string {
  const forwarded = String(req.headers["x-forwarded-host"] || "").split(",")[0].trim();
  return (forwarded || String(req.headers.host || "")).toLowerCase();
}

const hostOf = (origin: string): string | null => {
  try {
    return new URL(origin).host.toLowerCase();
  } catch {
    return null;
  }
};

/** Um endereço dos nossos sites, seja qual for o servidor a que o pedido chegou. */
function isOurOrigin(origin: string): boolean {
  const host = hostOf(origin);
  if (!host) return false;
  if (STATIC_ALLOWED_HOSTS.has(host) || extraAllowedHosts().has(host)) return true;
  return process.env.NODE_ENV !== "production" && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
}

export function isAllowedOrigin(origin: string, req: Request): boolean {
  return hostOf(origin) === requestHost(req) || isOurOrigin(origin);
}

/**
 * Em que site foi criada a sessão (campo «azp» do token do Clerk). Um token criado noutro site não serve aqui.
 * As apps não são sites e o token delas não traz o campo: só se aceita sem ele no cabeçalho Authorization, porque o cookie
 * vem sempre de um navegador. A regra está aqui, e não na opção `authorizedParties` do Clerk, porque a versão 3.11.1 do
 * @clerk/backend passou a recusar com ela todos os tokens sem o campo: atualizar a biblioteca deixava as apps de fora.
 */
export function isSessionFromOurSite(azp: unknown, fromCookie: boolean): boolean {
  if (typeof azp === "string" && azp) return isOurOrigin(azp);
  return !fromCookie;
}

export function originCheck(req: Request, res: Response, next: NextFunction) {
  if (!STATE_CHANGING.has(req.method)) return next();
  // RJ-13.3: a extensão de Chrome autentica-se com uma chave própria no cabeçalho (não com cookies),
  // por isso não há risco de pedido forjado por outro site; a origem chrome-extension:// é aceite.
  if (String(req.originalUrl || req.url || "").startsWith("/api/extension/") && /^Bearer rjx_/.test(String(req.headers.authorization || ""))) {
    return next();
  }

  const fetchSite = String(req.headers["sec-fetch-site"] || "").toLowerCase();
  if (fetchSite) {
    if (ALLOWED_FETCH_SITES.has(fetchSite)) return next();
    return reject(req, res, `sec-fetch-site=${fetchSite}`);
  }

  const origin = String(req.headers.origin || "");
  if (origin && origin !== "null") {
    if (isAllowedOrigin(origin, req)) return next();
    return reject(req, res, `origin=${origin}`);
  }
  if (origin === "null") return reject(req, res, "origin=null");

  return next();
}

function reject(req: Request, res: Response, reason: string) {
  console.warn(`[origin-check] blocked ${req.method} ${req.path} (${reason})`);
  return res.status(403).json({
    error: "Pedido de origem não autorizada",
    code: "CROSS_ORIGIN_BLOCKED",
  });
}
