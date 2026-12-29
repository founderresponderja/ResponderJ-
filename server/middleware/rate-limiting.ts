/**
 * Limites de pedidos por endereço de internet (IP), com duas contagens:
 *  - a de cada servidor da Vercel, em memória, que não custa nada;
 *  - a de todos os servidores juntos, na base de dados. Um programa que pede muito depressa é atendido por vários
 *    servidores ao mesmo tempo e, sem ela, em nenhum chegava ao limite. Grava-se de 10 em 10 pedidos: quem usa a app
 *    normalmente quase nunca lá chega.
 * O gasto com a IA, os emails e os ficheiros tem tetos próprios (services/daily-limits.ts).
 */
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import type { NextFunction, Request, Response } from "express";
import { hashIp } from "../services/consent-logic.js";
import { countInWindow } from "../services/daily-limits.js";
import { withTimeout } from "../utils/timeout.js";

const STEP = 10;
const MINUTE = 60_000;

interface Limit { name: string; windowMs: number; perServer: number; shared: number; error: string; code: string }

// O partilhado é mais folgado: a equipa inteira de um negócio pode sair para a internet pelo mesmo IP.
const GENERAL: Limit = { name: "geral", windowMs: MINUTE, perServer: 100, shared: 300,
  error: "Demasiados pedidos seguidos. Aguarde um minuto.", code: "API_RATE_LIMIT_EXCEEDED" };
// Um post leva até 10 fotos, e cada foto é um pedido. O teto de espaço é por dia (routes/social.ts).
const UPLOADS: Limit = { name: "ficheiros", windowMs: 10 * MINUTE, perServer: 60, shared: 180,
  error: "Demasiados ficheiros seguidos. Aguarde 10 minutos.", code: "UPLOAD_RATE_LIMIT_EXCEEDED" };

const isLocal = (req: Request) => process.env.NODE_ENV === "development" && req.ip === "127.0.0.1";
const refuse = (limit: Limit, res: Response) =>
  res.status(429).json({ error: limit.error, code: limit.code, retryAfter: Math.ceil(limit.windowMs / 1000) });

const perServer = (limit: Limit) => rateLimit({
  windowMs: limit.windowMs, max: limit.perServer, standardHeaders: true, legacyHeaders: false, skip: isLocal,
  handler: (_req: Request, res: Response) => refuse(limit, res),
});

export function acrossServers(limit: Limit, count = countInWindow) {
  const seen = new Map<string, { window: number; hits: number; over: boolean }>();
  return async (req: Request, res: Response, next: NextFunction) => {
    if (isLocal(req)) return next();
    const who = hashIp(ipKeyGenerator(req.ip || ""));
    if (!who) return next();
    const window = Math.floor(Date.now() / limit.windowMs);
    let mine = seen.get(who);
    if (mine?.window !== window) {
      if (seen.size > 5000) for (const [k, v] of seen) if (v.window !== window) seen.delete(k);
      seen.set(who, mine = { window, hits: 0, over: false });
    }
    mine.hits++;
    if (!mine.over && mine.hits % STEP === 0) {
      // Sem base de dados, fica a contagem deste servidor: um limite nunca pode deitar a app abaixo.
      const total = await withTimeout(count(limit.name, who, window, STEP), 1000, "limite de pedidos").catch(() => 0);
      if (total > limit.shared) mine.over = true;
    }
    return mine.over ? refuse(limit, res) : next();
  };
}

const general = [perServer(GENERAL), acrossServers(GENERAL)] as const;
const uploads = [perServer(UPLOADS), acrossServers(UPLOADS)] as const;

export const smartRateLimit = (req: any, res: any, next: any) => {
  const path = req.path.toLowerCase();
  if (!path.startsWith("/api/")) return next();
  const [server, shared] = path.includes("/upload") ? uploads : general;
  return (server as any)(req, res, (error?: unknown) => (error ? next(error) : shared(req, res, next)));
};
