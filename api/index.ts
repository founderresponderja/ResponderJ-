import express from "express";
import type { Request, Response } from "express";
import { GoogleGenAI } from "@google/genai";
import { ensureDatabaseConnection } from "../server/db.js";
import { retryOnce, withTimeout } from "../server/utils/timeout.js";
import { lazyGenAI, isGenAIConfigured, genAIConfig, mainModel, thinkingConfigFor } from "../server/services/genai-client.js";
import { requestLang, translateMessage } from "../server/i18n/messages.js";
import { AiLimitError, aiBlockedMessage, publicAiAccount, runWithAiAccount } from "../server/services/ai-budget.js";
import { hashIp } from "../server/services/consent-logic.js";
import { spendDaily } from "../server/services/daily-limits.js";
import { SOFIA_DOWN, preparePublicChat, createPublicChatLimiter, PUBLIC_CHAT_LIMITS, limitedMessage, clientIp, normalizeLanguage, toPlainText } from "../server/services/sofia-public.js";

// RJ-8.3: a app é montada de novo em cada tentativa de arranque. Antes, se o arranque falhasse
// (ex.: base de dados a acordar), a promessa falhada ficava guardada e TODOS os pedidos seguintes
// dessa instância falhavam até a Vercel a reciclar.
let currentApp: any = null;
let initialized = false;
let initializing: Promise<void> | null = null;
const ai = lazyGenAI; // cliente único (Agent Platform)

// Sofia da página inicial: validação, limite de pedidos e preços em server/services/sofia-public.ts.
const allowPublicChat = createPublicChatLimiter();

async function readBody(req: Request): Promise<any> {
  if (req.body && typeof req.body === "object") return req.body;
  const chunks: Uint8Array[] = [];
  let size = 0;
  await new Promise<void>((resolve, reject) => {
    req.on("data", (chunk) => {
      size += chunk.length;
      // Corpo acima de 32 KB: deixa de guardar (a mensagem da Sofia tem no máximo 1000 caracteres).
      if (size <= 32 * 1024) chunks.push(chunk);
    });
    req.on("end", () => resolve());
    req.on("error", reject);
  });
  if (size > 32 * 1024) return { tooLarge: true };
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return {};
  }
}

async function initApp() {
  if (initialized) return;
  if (initializing) {
    await initializing;
    return;
  }

  const started = Date.now();
  initializing = (async () => {
    const app = express();
    // Os endereços da API escrevem-se em minúsculas, como as regras de acesso os comparam.
    app.set("case sensitive routing", true);
    // A base de dados Neon pode estar a "acordar" no primeiro pedido: tenta duas vezes.
    await retryOnce(() => ensureDatabaseConnection(), 800);

    await runStartupMigrations();

    const { setupAuthRoutes, registerRoutes } = await import("../server/routes.js");
    const { originCheck } = await import("../server/middleware/origin-check.js");

    // Mensagens de erro na língua de quem pede (PT/EN/ES): server/i18n/localize.ts.
    const { localizeErrors } = await import("../server/i18n/localize.js");
    app.use(localizeErrors);

    // RJ-1.6: recusa pedidos que alteram dados vindos de outro site (CSRF).
    app.use(originCheck);

    // Stripe webhook must receive raw body for signature validation.
    app.use("/api/billing/webhook", express.raw({ type: "application/json" }));
    // RJ-5.6: webhook de email do Resend (assinatura sobre o corpo cru) e reportes com até 2 imagens.
    app.use("/api/incidents/inbound-email", express.raw({ type: "*/*", limit: "1mb" }));
    app.use("/api/incidents", express.json({ limit: "4mb" }));
    // Reclamações: foto da folha em papel (reduzida no browser; até ~1 MB em base64).
    app.use("/api/complaints/paper", express.json({ limit: "4mb" }));
    app.use(express.json({ limit: "1mb" }));
    app.use(express.urlencoded({ extended: false, limit: "1mb" }));

    // RJ-8.2: regista as respostas 5xx da API (agrupadas) para o backoffice → Saúde técnica.
    const { recordAppError } = await import("../server/services/error-tracking.js");
    const { shouldRecordStatus, sanitizeClientError } = await import("../server/services/error-tracking-logic.js");
    app.use((req: any, res: any, next: any) => {
      const originalJson = res.json.bind(res);
      res.json = (body: any) => {
        // Teto diário da IA: cada rota trata a falha à sua maneira; aqui a pessoa fica a saber a razão.
        const paused = res.statusCode >= 500 ? aiBlockedMessage() : null;
        if (paused) { res.statusCode = 429; return originalJson({ error: paused, message: paused, code: "AI_DAILY_LIMIT" }); }
        if (res.statusCode >= 500 && body && typeof body === "object") res.locals.errorMessage = body.message || body.error;
        return originalJson(body);
      };
      res.on("finish", () => {
        const path = String(req.originalUrl || req.url || "").split("?")[0];
        if (res.locals.errorRecorded || !shouldRecordStatus(res.statusCode, path)) return;
        recordAppError({
          source: "server",
          kind: "http_500",
          message: `${res.statusCode} ${req.method} ${String(res.locals.errorMessage || "").slice(0, 300)}`.trim(),
          path,
          userId: Number(req.user?.id) || null,
          sample: { status: res.statusCode, method: req.method },
        });
      });
      next();
    });

    // Erros do navegador (sem sessão obrigatória; limitado por IP).
    const clientErrorHits = new Map<string, { n: number; t: number }>();
    app.post("/api/client-errors", async (req: any, res: any) => {
      // Sem sessão e grava na base de dados: além do limite por endereço, um teto por dia para todos.
      const ip = String(req.headers["x-forwarded-for"] || req.ip || "").split(",")[0].trim();
      const now = Date.now();
      const hit = clientErrorHits.get(ip);
      if (hit && now - hit.t < 60000 && hit.n >= 20) return res.status(204).end();
      clientErrorHits.set(ip, hit && now - hit.t < 60000 ? { n: hit.n + 1, t: hit.t } : { n: 1, t: now });
      let body = req.body;
      if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = {}; } }
      // O teto por visitante evita que um só gaste o de todos e os erros dos outros deixem de ficar registados.
      if (!(await spendDaily([{ key: `erros-navegador:${hashIp(ip)}`, max: 200 }, { key: "erros-navegador", max: 5000 }])).ok) return res.status(204).end();
      const e = sanitizeClientError(body || {});
      // Grava antes de responder: depois da resposta a Vercel congela a função.
      await recordAppError({ source: "client", kind: e.kind, message: e.message, path: e.path, sample: { stack: e.stack, userAgent: e.userAgent } });
      res.status(204).end();
    });

    await setupAuthRoutes(app);
    await registerRoutes(app);

    // Exceções que chegam ao fim da cadeia (next(err)).
    app.use(async (err: any, req: any, res: any, _next: any) => {
      // Pedido mal formado (JSON inválido ou grande demais): é erro de quem pede, não do servidor.
      if (!res.headersSent && (err?.type === "entity.parse.failed" || err?.type === "entity.too.large")) {
        return res.status(err.type === "entity.too.large" ? 413 : 400)
          .json({ message: err.type === "entity.too.large" ? "O pedido é demasiado grande." : "Pedido inválido." });
      }
      res.locals.errorRecorded = true;
      await recordAppError({
        source: "server",
        kind: "exception",
        message: String(err?.message || err || "erro"),
        path: String(req.originalUrl || req.url || "").split("?")[0],
        userId: Number(req.user?.id) || null,
        sample: { stack: String(err?.stack || "").slice(0, 4000) },
      });
      if (!res.headersSent) res.status(500).json({ message: "Ocorreu um erro. Tente outra vez." });
    });
    currentApp = app;
    initialized = true;
    console.log(`[cold-start] app pronta em ${Date.now() - started} ms`);
  })();

  try {
    await initializing;
  } catch (error) {
    // Não guardar a falha: o pedido seguinte tenta arrancar de novo.
    initializing = null;
    throw error;
  }
}


async function runStartupMigrations() {
  console.warn("[migrations] automatic startup migrations disabled");
}

export default async function handler(req: Request, res: Response) {
  // Respostas dadas antes da app Express (e do tradutor localizeErrors): também na língua de quem pede.
  const said = (text: string) => translateMessage(text, requestLang(req.headers as any));
  // RJ-8.3: verificação de saúde rápida (sem montar a app): base de dados e tempo de arranque.
  if (req.method === "GET" && req.url?.split("?")[0] === "/api/health") {
    const t = Date.now();
    let database = "ok";
    try {
      await withTimeout(ensureDatabaseConnection(), 5000, "base de dados");
    } catch {
      database = "falha";
    }
    return res.status(database === "ok" ? 200 : 503).json({
      status: database === "ok" ? "ok" : "degradado",
      database,
      databaseMs: Date.now() - t,
      appReady: initialized,
      ai: isGenAIConfigured() ? "ok" : "por configurar",
      time: new Date().toISOString(),
    });
  }

  // Fast-path chat endpoint in serverless to avoid heavy app bootstrap failures.
  if (req.method === "POST" && req.url?.startsWith("/api/ai/chat")) {
    try {
      const body = await readBody(req);
      const prepared = preparePublicChat(body);
      if (prepared.ok === false) {
        const refused = prepared as { status: number; error: string };
        return res.status(refused.status).json({ error: refused.error });
      }
      const ip = clientIp(req.headers as any, (req.socket as any)?.remoteAddress || "");
      if (!allowPublicChat(ip)) {
        res.setHeader("Retry-After", "60");
        return res.status(429).json({ error: limitedMessage(normalizeLanguage(body?.language)) });
      }
      if (!isGenAIConfigured()) {
        return res.status(503).json({ error: said(SOFIA_DOWN), message: said(SOFIA_DOWN) });
      }
      // A contagem acima é de cada servidor. Esta é a de todos: um visitante não gasta sozinho as perguntas do dia.
      if (!(await spendDaily([{ key: `sofia-visitante:${hashIp(ip)}`, max: PUBLIC_CHAT_LIMITS.perIpPerDay }])).ok) {
        return res.status(429).json({ error: said(SOFIA_DOWN), message: said(SOFIA_DOWN) });
      }

      const response = await withTimeout(runWithAiAccount(publicAiAccount(), () => ai.models.generateContent({
        model: mainModel(),
        contents: prepared.prompt,
        config: {
          systemInstruction: prepared.systemInstruction,
          temperature: 0.7,
          // Os modelos Gemini 3 contam o "pensamento" nos tokens de saída: margem maior.
          maxOutputTokens: 1024,
          ...thinkingConfigFor(mainModel()),
        },
      })), 20000, "Sofia");

      return res.status(200).json({
        response: toPlainText(response.text || ""),
        timestamp: new Date().toISOString(),
      });
    } catch (error: any) {
      if (error instanceof AiLimitError) return res.status(429).json({ error: said(SOFIA_DOWN), message: said(SOFIA_DOWN) });
      // Antes o erro ficava escondido: agora fica nos registos da Vercel e na Saúde técnica (RJ-8.2).
      const detail = String(error?.message || error || "Chat error").slice(0, 500);
      console.error(`[sofia] erro da IA (${genAIConfig().description}, modelo ${mainModel()}): ${detail}`);
      await import("../server/services/error-tracking.js")
        .then(({ recordAppError }) => recordAppError({ source: "server", kind: "exception", message: `Sofia: ${detail}`, path: "/api/ai/chat" }))
        .catch(() => undefined);
      return res.status(500).json({ error: said(SOFIA_DOWN), message: said(SOFIA_DOWN) });
    }
  }

  try {
    await initApp();
  } catch (error: any) {
    console.error("[cold-start] arranque falhou:", error?.message);
    return res.status(503).json({ message: said("Serviço a arrancar. Tente de novo dentro de alguns segundos.") });
  }
  return currentApp(req, res);
}
