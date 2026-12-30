// RJ-5.6: reporte de erros pelo cliente (na app) e por email (Resend Inbound).
// POST /api/incidents                 -> novo reporte (até 2 imagens)
// GET  /api/incidents/mine            -> os reportes do próprio cliente
// POST /api/incidents/inbound-email   -> webhook do Resend (email.received)

import { Router } from "express";
import { desc, eq } from "drizzle-orm";
import { db } from "../db.js";
import { establishments, incidents } from "../../shared/schema.js";
import { requireAuth } from "../auth.js";
import { createIncident, findUserIdByEmail } from "../services/incident-service.js";
import { storeInboundComplaint } from "../services/complaint-service.js";
import { complaintsTokenFromRecipients } from "../services/complaint-logic.js";
import { htmlToPlainText } from "../utils/plain-text.js";
import { buildForward, contactRecipient, forwardTarget } from "../services/contact-forward-logic.js";
import { emailAddress } from "../services/complaint-logic.js";
import { hasRoom, limitKeyFor, spendDaily, type DailyLimit } from "../services/daily-limits.js";
import { alertOperators } from "../services/operator-alert.js";
import {
  ALLOWED_IMAGE_TYPES, MAX_ATTACHMENTS, MAX_ATTACHMENT_BYTES, base64Bytes, isImage, validateAttachments, verifySvixSignature,
} from "../services/incident-logic.js";

const router = Router();

router.post("/", requireAuth, async (req: any, res) => {
  try {
    // O reporte é sempre da pessoa que o faz (um membro de equipa não reporta em nome do dono).
    const reporter = req.member || req.user;
    const description = String(req.body?.description || "").trim();
    const subject = String(req.body?.subject || "").trim().slice(0, 200) || null;
    if (description.length < 10) return res.status(400).json({ message: "Descreva o erro (pelo menos 10 caracteres)." });
    if (description.length > 5000) return res.status(400).json({ message: "A descrição pode ter no máximo 5000 caracteres." });

    const raw = Array.isArray(req.body?.attachments) ? req.body.attachments : [];
    const attachments = raw.map((a: any) => {
      const dataBase64 = String(a?.dataBase64 || "").replace(/^data:[^,]+,/, "");
      return { filename: String(a?.filename || "").slice(0, 120) || null, contentType: String(a?.contentType || ""), sizeBytes: base64Bytes(dataBase64), dataBase64 };
    });
    const invalid = validateAttachments(attachments.map((a: any) => ({ contentType: a.contentType, size: a.sizeBytes })));
    if (invalid) return res.status(400).json({ message: invalid });
    if (!attachments.every((a: any) => isImage(a.contentType, a.dataBase64))) return res.status(400).json({ message: "Fotografia inválida. Use JPG, PNG ou WebP." });
    if (!(await spendDaily([{ key: `reportes:${Number(reporter.id)}`, max: 20 }])).ok) {
      return res.status(429).json({ message: "Já recebemos muitos reportes seus hoje. Volte a tentar amanhã." });
    }

    const inc = await createIncident({
      userId: Number(reporter.id),
      reporterEmail: String(reporter.email),
      source: "app",
      subject,
      description,
      pageUrl: String(req.body?.pageUrl || "").slice(0, 500) || null,
      attachments,
    });
    res.json({ id: inc.id, severity: inc.severity, slaBusinessDays: inc.slaBusinessDays, dueAt: inc.dueAt });
  } catch (error: any) {
    console.error("[incidents] create failed:", error?.message);
    res.status(500).json({ message: "Não foi possível registar o reporte. Tente novamente." });
  }
});

router.get("/mine", requireAuth, async (req: any, res) => {
  const reporter = req.member || req.user;
  const rows = await db.select({
    id: incidents.id, subject: incidents.subject, aiSummary: incidents.aiSummary, status: incidents.status,
    severity: incidents.severity, dueAt: incidents.dueAt, createdAt: incidents.createdAt, resolvedAt: incidents.resolvedAt,
  }).from(incidents).where(eq(incidents.userId, Number(reporter.id))).orderBy(desc(incidents.createdAt)).limit(50);
  res.json(rows);
});

// ---------------------------------------------------------------------------
// Email: o Resend recebe o email e avisa este endereço (webhook assinado).
// O corpo e os anexos não vêm no aviso: vão-se buscar à API do Resend.
// ---------------------------------------------------------------------------
/** Emails recebidos: tetos por destino e, em cada destino, por remetente (o do Livro de Reclamações escreve a todos os negócios). */
const emailLimits = (target: string, max: number, from: string): DailyLimit[] =>
  [{ key: `emails-de:${target}:${limitKeyFor(emailAddress(from))}`, max: 30 }, { key: `emails-para:${target}`, max }];

/** Um aviso por dia e por destino, para que o de um endereço não esconda o de outro. */
const alertTooManyEmails = (target: string, name: string, what: string) => alertOperators(`emails:${target}`, `Emails a mais: ${name}`,
  `Hoje chegaram emails a mais para ${name}. ${what}\n\nTodos os emails recebidos estão em https://resend.com/emails/receiving.`);

/** Contacto e reportes de erro: passado o teto, o email fica só no Resend. */
async function emailRoom(target: string, name: string, max: number, from: string): Promise<boolean> {
  const { ok } = await spendDaily(emailLimits(target, max, from));
  if (!ok) await alertTooManyEmails(target, name, "Os que passam do teto não entram na app.");
  return ok;
}

// Ler emails recebidos exige uma chave com "Full access". A chave de envio
// (RESEND_API_KEY, "Sending access") não chega; usa-se RESEND_INBOUND_API_KEY.
async function resendGet(path: string) {
  const key = process.env.RESEND_INBOUND_API_KEY || process.env.RESEND_API_KEY;
  const res = await fetch(`https://api.resend.com${path}`, { headers: { Authorization: `Bearer ${key}` } });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Resend ${res.status}: ${data?.message || "erro"}`);
  return data;
}

router.post("/inbound-email", async (req: any, res) => {
  const secret = process.env.RESEND_INBOUND_WEBHOOK_SECRET || "";
  const rawBody = Buffer.isBuffer(req.body) ? req.body.toString("utf8") : "";
  const ok = verifySvixSignature(rawBody, {
    id: String(req.headers["svix-id"] || ""),
    timestamp: String(req.headers["svix-timestamp"] || ""),
    signature: String(req.headers["svix-signature"] || ""),
  }, secret);
  if (!ok) return res.status(400).json({ error: "Assinatura inválida." });

  let event: any;
  try { event = JSON.parse(rawBody); } catch { return res.status(400).json({ error: "JSON inválido." }); }
  if (event?.type !== "email.received") return res.json({ ignored: true });

  const emailId = String(event.data?.email_id || "");
  const from = String(event.data?.from || "").trim().toLowerCase();
  if (!emailId || !from) return res.status(400).json({ error: "Email incompleto." });

  // RJ-13.1: emails para reclamacoes-<código>@ vão para a caixa de reclamações do negócio, não para os erros.
  const complaintsToken = complaintsTokenFromRecipients(event.data?.to);
  if (complaintsToken) {
    // Pode ser uma reclamação com prazo legal: nunca se deita fora. Com 503, o Resend volta a tentar durante horas, e
    // só contam as que ficam guardadas (as repetições do mesmo aviso não gastam o teto).
    const limits = emailLimits(`negocio:${complaintsToken}`, 100, from);
    if (!(await hasRoom(limits))) {
      const [business] = await db.select({ name: establishments.name }).from(establishments).where(eq(establishments.complaintsToken, complaintsToken));
      await alertTooManyEmails(complaintsToken, `as reclamações de «${business?.name || "negócio apagado"}»`,
        "Podem ser reclamações com prazo legal. O Resend volta a tentar durante horas; se o teto não chegar, suba-o em server/routes/incidents.ts.");
      return res.status(503).json({ ignored: false, reason: "limite diário" });
    }
    try {
      const result = await storeInboundComplaint({
        token: complaintsToken,
        emailId,
        from,
        subject: String(event.data?.subject || ""),
        fetchEmail: (id) => resendGet(`/emails/receiving/${encodeURIComponent(id)}`),
        fetchAttachments: async (id) => ((await resendGet(`/emails/receiving/${encodeURIComponent(id)}/attachments`))?.data || []),
        download: async (url) => {
          const file = await fetch(url, { signal: AbortSignal.timeout(15_000) });
          return file.ok ? new Uint8Array(await file.arrayBuffer()) : null;
        },
      });
      if (result.stored) await spendDaily(limits);
      return res.json({ complaint: true, ...result });
    } catch (error: any) {
      console.error("[complaints] inbound failed:", error?.message);
      // 500 faz o Resend tentar outra vez mais tarde.
      return res.status(500).json({ error: "Não foi possível guardar a reclamação." });
    }
  }

  // Email de contacto geral (geral@responderja.pt e outros do domínio principal): reencaminhar.
  const contactTo = contactRecipient(event.data?.to);
  if (contactTo) {
    if (!(await emailRoom("contacto", "o contacto geral", 100, from))) return res.json({ ignored: true, reason: "limite diário" });
    try {
      const email = await resendGet(`/emails/receiving/${encodeURIComponent(emailId)}`);
      const list = await resendGet(`/emails/receiving/${encodeURIComponent(emailId)}/attachments`).catch(() => ({ data: [] }));
      const body = buildForward({
        emailId, recipient: contactTo, from: String(email?.from || event.data?.from || ""),
        subject: String(event.data?.subject || email?.subject || ""),
        text: String(email?.text || "").trim() || htmlToPlainText(email?.html),
        html: String(email?.html || ""),
        attachments: (list?.data || []) as any[],
      }, process.env.EMAIL_FROM || "Responder Já <nao-responder@responderja.pt>", forwardTarget(process.env));
      const sent = await fetch("https://api.resend.com/emails", {
        method: "POST",
        signal: AbortSignal.timeout(15000),
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
          // O Resend pode repetir o aviso: o mesmo email só é reencaminhado uma vez.
          "Idempotency-Key": `contact-forward-${emailId}`,
        },
        body: JSON.stringify(body),
      });
      const data: any = await sent.json().catch(() => ({}));
      if (!sent.ok) throw new Error(`Resend ${sent.status}: ${data?.message || "erro"}`);
      return res.json({ forwarded: true, id: data?.id });
    } catch (error: any) {
      console.error("[contact] forward failed:", error?.message);
      return res.status(500).json({ error: "Não foi possível reencaminhar." });
    }
  }

  // Idempotência: o Resend pode repetir o aviso.
  const [existing] = await db.select({ id: incidents.id }).from(incidents).where(eq(incidents.inboundEmailId, emailId));
  if (existing) return res.json({ duplicate: true, id: existing.id });
  if (!(await emailRoom("reportes", "os reportes de erro", 200, from))) return res.json({ ignored: true, reason: "limite diário" });

  try {
    const email = await resendGet(`/emails/receiving/${encodeURIComponent(emailId)}`);
    const text = String(email?.text || "").trim() || htmlToPlainText(email?.html);
    const description = (text || "(email sem texto)").slice(0, 5000);

    // Até 2 imagens aceites (tipo e tamanho); as restantes ficam de fora e isso é anotado.
    const list = await resendGet(`/emails/receiving/${encodeURIComponent(emailId)}/attachments`).catch(() => ({ data: [] }));
    const attachments: Array<{ filename: string | null; contentType: string; sizeBytes: number; dataBase64: string }> = [];
    let skipped = 0;
    for (const a of (list?.data || []) as any[]) {
      const type = String(a?.content_type || "");
      if (attachments.length >= MAX_ATTACHMENTS || !ALLOWED_IMAGE_TYPES.includes(type) || Number(a?.size || 0) > MAX_ATTACHMENT_BYTES || !a?.download_url) {
        skipped++;
        continue;
      }
      const file = await fetch(a.download_url);
      if (!file.ok) { skipped++; continue; }
      const buf = Buffer.from(await file.arrayBuffer());
      const dataBase64 = buf.toString("base64");
      if (buf.length > MAX_ATTACHMENT_BYTES || !isImage(type, dataBase64)) { skipped++; continue; }
      attachments.push({ filename: String(a?.filename || "") || null, contentType: type, sizeBytes: buf.length, dataBase64 });
    }

    // O remetente de um email escreve-se à mão: só conta como cliente se a assinatura do domínio dele bater certo.
    const signed = email?.authentication?.dmarc === "pass" || email?.authentication?.dkim === "pass";
    const inc = await createIncident({
      userId: signed ? await findUserIdByEmail(emailAddress(from)) : null,
      reporterEmail: from,
      source: "email",
      subject: String(event.data?.subject || email?.subject || "").slice(0, 200) || null,
      description: skipped ? `${description}\n\n[${skipped} anexo(s) não aceite(s): só até ${MAX_ATTACHMENTS} imagens JPEG/PNG/WebP de 1 MB]` : description,
      attachments,
      inboundEmailId: emailId,
    });
    res.json({ ok: true, id: inc.id });
  } catch (error: any) {
    console.error("[incidents] inbound email failed:", error?.message);
    // 500: o Resend volta a tentar.
    res.status(500).json({ error: "Falha ao processar o email." });
  }
});

export default router;
