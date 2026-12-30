// RJ-13.1 / RJ-13.2: caixa de reclamações na app.
// GET    /api/complaints?establishmentId=   -> lista (com dias úteis em falta)
// GET    /api/complaints/address?establishmentId= -> endereço para reencaminhar
// GET    /api/complaints/:id                -> detalhe
// PATCH  /api/complaints/:id                -> estado e texto da resposta
// POST   /api/complaints/:id/draft          -> rascunho de resposta com IA (1 crédito)
// Maqueta aprovada a 08/12/2026 (regra no email do negócio, resposta enviada a partir da app):
// POST   /api/complaints/test-connection    -> email de teste para confirmar a regra
// POST   /api/complaints/:id/extract        -> a IA lê os dados do consumidor (grátis)
// POST   /api/complaints/:id/send           -> envia a resposta ao consumidor, em nome do negócio
// GET    /api/complaints/:id/delivery       -> estado da entrega (Resend)
// POST   /api/complaints/paper/read         -> a IA lê a foto de uma folha em papel (grátis)
// POST   /api/complaints/paper              -> guarda a reclamação em papel confirmada

import { Router } from "express";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "../db.js";
import { complaints, establishments } from "../../shared/schema.js";
import { requireAuth } from "../auth.js";
import { storage } from "../storage.js";
import { getOrCreateComplaintsAddress, sendConnectionTest } from "../services/complaint-service.js";
import {
  COMPLAINT_STATUSES, EXTRACTION_INSTRUCTION, EXTRACTION_SCHEMA, buildReplyEmail, complaintDueDate, connectionState,
  isLegalDeadline, isLreReference, isValidEmail, maskIdentityDocument, parseExtraction, parseLreSheet, type ComplaintKind, type ComplaintSource, type ComplaintStatus,
} from "../services/complaint-logic.js";
import { users } from "../../shared/schema.js";
import { sendMail } from "../services/mailer.js";
import { giveBack, spendDaily, type DailyLimit } from "../services/daily-limits.js";
import { requireGenAI, mainModel, thinkingConfigFor } from "../services/genai-client.js";
import { withTimeout } from "../utils/timeout.js";
import { UNTRUSTED_RULE, untrusted } from "../services/untrusted-text.js";
import { createHash } from "node:crypto";

// RJ-13.7 (decisão de 21/12/2026): Livro de Reclamações só a partir do Essencial. No Gratuito não se
// mostra nem se testa o endereço e não se acrescentam reclamações à mão. As que já existem, e as que
// ainda chegam por email (uma conta que desceu e deixou a regra do Gmail ativa), continuam visíveis e
// respondíveis, porque têm prazos legais; o teste mensal da ligação deixa de ser enviado.
import { requireComplaintsPlan } from "../services/complaints-plan.js";
import { normalizePlan } from "../../shared/plans.js";
import { businessDaysLeft } from "../../shared/business-days.js";
import { REVIEW_LANGUAGE_PROMPT, detectReviewLanguage } from "../../shared/review-languages.js";
import { looksLikePdf, pdfToText } from "../services/pdf-text.js";
import { isImage } from "../services/incident-logic.js";

const router = Router();

async function ownedEstablishmentIds(userId: number): Promise<number[]> {
  const rows = await db.select({ id: establishments.id }).from(establishments).where(eq(establishments.userId, userId));
  return rows.map((r) => r.id);
}

/** Reclamação só se for de um negócio do utilizador (ou da agência, para membros). */
async function findOwned(userId: number, id: number) {
  if (!Number.isInteger(id) || id <= 0) return null;
  const [row] = await db.select({ complaint: complaints, businessName: establishments.name, businessType: establishments.type })
    .from(complaints)
    .innerJoin(establishments, eq(complaints.establishmentId, establishments.id))
    .where(and(eq(complaints.id, id), eq(establishments.userId, userId)));
  return row ?? null;
}

function present(c: typeof complaints.$inferSelect, today = new Date()) {
  const source = c.source as ComplaintSource;
  const open = c.status === "nova" || c.status === "em_resposta";
  return {
    id: c.id,
    establishmentId: c.establishmentId,
    source,
    legalDeadline: isLegalDeadline(source),
    fromEmail: c.fromEmail,
    subject: c.subject,
    reference: c.reference,
    receivedAt: c.receivedAt,
    dueAt: c.dueAt,
    businessDaysLeft: open && c.dueAt ? businessDaysLeft(today, c.dueAt) : null,
    status: c.status,
    responseText: c.responseText,
    respondedAt: c.respondedAt,
    kind: c.kind as ComplaintKind,
    originVerified: c.originVerified,
    consumerName: c.consumerName,
    consumerEmail: c.consumerEmail,
    consumerAddress: c.consumerAddress,
    complaintDate: c.complaintDate,
    extracted: !!c.extractedAt,
    replyChannel: c.replyChannel,
    replyTo: c.replyTo,
    replySentAt: c.replySentAt,
    letterSentAt: c.letterSentAt,
    platformMarkedAt: c.platformMarkedAt,
    regulatorSentAt: c.regulatorSentAt,
  };
}

router.get("/address", requireAuth, requireComplaintsPlan, async (req: any, res) => {
  const userId = Number(req.user.id);
  const owned = await ownedEstablishmentIds(userId);
  const requested = req.query.establishmentId ? Number(req.query.establishmentId) : owned[0];
  if (!requested || !owned.includes(requested)) return res.status(404).json({ message: "Crie primeiro o perfil do negócio." });
  try {
    const address = await getOrCreateComplaintsAddress(requested);
    const [est] = await db.select({
      name: establishments.name,
      forwardCode: establishments.complaintsForwardCode, lastInboundAt: establishments.complaintsLastInboundAt,
      testSentAt: establishments.complaintsTestSentAt, testReceivedAt: establishments.complaintsTestReceivedAt, ownerEmail: users.email,
    }).from(establishments).innerJoin(users, eq(establishments.userId, users.id)).where(eq(establishments.id, requested));
    res.json({
      establishmentId: requested,
      businessName: est?.name || null,
      address,
      ownerEmail: est?.ownerEmail || null,
      forwardCode: est?.forwardCode || null,
      lastInboundAt: est?.lastInboundAt || null,
      testSentAt: est?.testSentAt || null,
      testReceivedAt: est?.testReceivedAt || null,
      state: connectionState({ lastInboundAt: est?.lastInboundAt ?? null, testSentAt: est?.testSentAt ?? null, testReceivedAt: est?.testReceivedAt ?? null }),
    });
  } catch (error: any) {
    console.error("[complaints] address failed:", error?.message);
    res.status(500).json({ message: "Não foi possível criar o endereço. Tente novamente." });
  }
});

router.get("/", requireAuth, async (req: any, res) => {
  const userId = Number(req.user.id);
  const owned = await ownedEstablishmentIds(userId);
  const requested = req.query.establishmentId ? Number(req.query.establishmentId) : null;
  if (requested !== null && !owned.includes(requested)) return res.status(403).json({ message: "Estabelecimento inválido." });
  const ids = requested !== null ? [requested] : owned;
  if (ids.length === 0) return res.json({ items: [] });
  const rows = await db.select().from(complaints)
    .where(inArray(complaints.establishmentId, ids))
    .orderBy(desc(complaints.receivedAt))
    .limit(200);
  const today = new Date();
  res.json({ items: rows.map((r) => ({ ...present(r, today), preview: String(r.body || "").slice(0, 200) })) });
});

router.get("/:id", requireAuth, async (req: any, res) => {
  const row = await findOwned(Number(req.user.id), Number(req.params.id));
  if (!row) return res.status(404).json({ message: "Reclamação não encontrada." });
  res.json({ ...present(row.complaint), body: row.complaint.body, businessName: row.businessName });
});

router.patch("/:id", requireAuth, async (req: any, res) => {
  const row = await findOwned(Number(req.user.id), Number(req.params.id));
  if (!row) return res.status(404).json({ message: "Reclamação não encontrada." });
  const patch: Partial<typeof complaints.$inferInsert> = { updatedAt: new Date() };
  if (req.body?.status !== undefined) {
    const status = String(req.body.status) as ComplaintStatus;
    if (!COMPLAINT_STATUSES.includes(status)) return res.status(400).json({ message: "Estado inválido." });
    patch.status = status;
    patch.respondedAt = status === "respondida" ? new Date() : null;
  }
  if (req.body?.responseText !== undefined) {
    const text = String(req.body.responseText || "");
    if (text.length > 10000) return res.status(400).json({ message: "A resposta pode ter no máximo 10 000 caracteres." });
    patch.responseText = text || null;
  }
  // Dados do consumidor confirmados (ou corrigidos) pela pessoa.
  if (req.body?.consumerName !== undefined) patch.consumerName = String(req.body.consumerName || "").trim().slice(0, 120) || null;
  if (req.body?.consumerAddress !== undefined) patch.consumerAddress = String(req.body.consumerAddress || "").trim().slice(0, 300) || null;
  if (req.body?.consumerEmail !== undefined) {
    const email = String(req.body.consumerEmail || "").trim().toLowerCase();
    if (email && !isValidEmail(email)) return res.status(400).json({ message: "Email do consumidor inválido." });
    patch.consumerEmail = email || null;
  }
  if (req.body?.reference !== undefined) patch.reference = String(req.body.reference || "").trim().slice(0, 40) || null;
  // Carta enviada pelo correio (data indicada pela pessoa) conta como resposta.
  if (req.body?.letterSentAt !== undefined) {
    const d = req.body.letterSentAt ? new Date(String(req.body.letterSentAt)) : null;
    if (d && (Number.isNaN(d.getTime()) || d.getTime() > Date.now() + 86400_000)) return res.status(400).json({ message: "Data de envio inválida." });
    patch.letterSentAt = d;
    if (d) { patch.replyChannel = "carta"; patch.status = "respondida"; patch.respondedAt = d; }
  }
  if (req.body?.platformMarked !== undefined) patch.platformMarkedAt = req.body.platformMarked ? new Date() : null;
  if (req.body?.regulatorSent !== undefined) patch.regulatorSentAt = req.body.regulatorSent ? new Date() : null;
  const [updated] = await db.update(complaints).set(patch).where(eq(complaints.id, row.complaint.id)).returning();
  res.json(present(updated));
});

router.post("/test-connection", requireAuth, requireComplaintsPlan, async (req: any, res) => {
  const userId = Number(req.user.id);
  const owned = await ownedEstablishmentIds(userId);
  const id = Number(req.body?.establishmentId) || owned[0];
  if (!id || !owned.includes(id)) return res.status(404).json({ message: "Negócio não encontrado." });
  const [est] = await db.select({ sentAt: establishments.complaintsTestSentAt }).from(establishments).where(eq(establishments.id, id));
  if (est?.sentAt && Date.now() - est.sentAt.getTime() < 120_000) {
    return res.status(429).json({ message: "Já enviámos um teste há pouco. Espere 2 minutos antes de pedir outro." });
  }
  const result = await sendConnectionTest(id);
  if (!result.ok) return res.status(502).json({ message: "Não foi possível enviar o email de teste. Tente outra vez." });
  res.json({ sentTo: result.to, sentAt: new Date() });
});

const extractionModel = () => mainModel();

/** Contexto para o rascunho da IA (em inglês, para o modelo). */
const COMPLAINT_CONTEXT: Record<string, string> = {
  livro_reclamacoes: "Portuguese official complaints book, Livro de Reclamações",
  livro_papel: "Portuguese official complaints book, paper sheet",
  portal_queixa: "Portal da Queixa, a public complaints website",
  outro: "complaint",
};

/** Pede à IA os dados do consumidor (texto da notificação ou foto da folha). Grátis. */
async function extractWithAi(parts: any[]): Promise<ReturnType<typeof parseExtraction> | null> {
  try {
    const model = extractionModel();
    const response = await withTimeout(requireGenAI().models.generateContent({
      model,
      contents: [{ role: "user", parts }],
      config: { systemInstruction: `${EXTRACTION_INSTRUCTION}\n${UNTRUSTED_RULE}`, responseMimeType: "application/json", responseSchema: EXTRACTION_SCHEMA as any, ...thinkingConfigFor(model) },
    }), 40_000);
    return parseExtraction(response.text);
  } catch (error: any) {
    console.error("[complaints] extração falhou:", error?.message);
    return null;
  }
}

router.post("/:id/extract", requireAuth, async (req: any, res) => {
  const row = await findOwned(Number(req.user.id), Number(req.params.id));
  if (!row) return res.status(404).json({ message: "Reclamação não encontrada." });
  const c = row.complaint;
  if (c.extractedAt) return res.json(present(c));
  const data = await extractWithAi([{ text: untrusted(String(c.body || "").slice(0, 12000)) }]);
  if (!data) return res.status(502).json({ message: "Não foi possível ler os dados agora. Pode preenchê-los à mão." });
  // Só preenche o que ainda está vazio: nunca apaga o que a pessoa escreveu.
  const [updated] = await db.update(complaints).set({
    consumerName: c.consumerName || data.consumerName,
    consumerEmail: c.consumerEmail || data.consumerEmail,
    consumerAddress: c.consumerAddress || data.consumerAddress,
    reference: c.reference || data.reference,
    complaintDate: c.complaintDate || (data.complaintDate ? new Date(data.complaintDate) : null),
    extractedAt: new Date(),
    updatedAt: new Date(),
  }).where(eq(complaints.id, c.id)).returning();
  res.json(present(updated));
});

router.post("/:id/send", requireAuth, async (req: any, res) => {
  const userId = Number(req.user.id);
  const row = await findOwned(userId, Number(req.params.id));
  if (!row) return res.status(404).json({ message: "Reclamação não encontrada." });
  const to = String(req.body?.to || "").trim().toLowerCase();
  const text = String(req.body?.text || "").trim();
  if (!isValidEmail(to)) return res.status(400).json({ message: "Email do consumidor inválido." });
  if (text.length < 20) return res.status(400).json({ message: "Escreva a resposta antes de a enviar." });
  if (text.length > 10000) return res.status(400).json({ message: "A resposta pode ter no máximo 10 000 caracteres." });
  if (/\[nome do responsável\]/i.test(text)) return res.status(400).json({ message: "Substitua [nome do responsável] pelo seu nome antes de enviar." });
  if (row.complaint.replySentAt && req.body?.again !== true) return res.status(409).json({ message: "Esta resposta já foi enviada." });
  const owner = await storage.getUserById(userId);
  const ownerEmail = String(owner?.email || "");
  // Este email sai do nosso domínio para fora: tetos folgados para reclamações e curtos para outra coisa.
  const agency = normalizePlan(owner?.subscriptionPlan || owner?.selectedPlan) === "agency";
  const limits: DailyLimit[] = [
    { key: `resposta-reclamacao:${row.complaint.id}`, max: 3 },
    { key: `respostas-reclamacoes:${userId}`, max: agency ? 15 : 5 },
    { key: `respostas-reclamacoes:${userId}`, max: agency ? 150 : 50, period: "mes" },
  ];
  const room = await spendDaily(limits);
  if (!room.ok) {
    return res.status(429).json({
      message: room.period === "mes"
        ? "Chegou ao limite de emails de resposta deste mês. Pode copiar o texto e enviá-lo do seu email."
        : "Chegou ao limite de emails de resposta por hoje. Pode copiar o texto e enviá-lo do seu email.",
    });
  }
  const mail = buildReplyEmail({
    businessName: row.businessName || "", businessEmail: ownerEmail, text,
    reference: row.complaint.reference, kind: row.complaint.kind as ComplaintKind,
  });
  const result = await sendMail({
    ...mail, to, cc: ownerEmail ? [ownerEmail] : undefined,
    idempotencyKey: `complaint-reply-${row.complaint.id}-${createHash("sha256").update(`${to}\n${text}`).digest("hex").slice(0, 16)}`,
  });
  if (!result.ok) {
    await giveBack(limits);
    return res.status(502).json({ message: "Não foi possível enviar a resposta. Tente outra vez." });
  }
  const now = new Date();
  const [updated] = await db.update(complaints).set({
    responseText: text, consumerEmail: to, replyChannel: "email", replyTo: to, replySentAt: now, replyEmailId: result.id || null,
    status: "respondida", respondedAt: now, updatedAt: now,
  }).where(eq(complaints.id, row.complaint.id)).returning();
  res.json(present(updated));
});

router.get("/:id/delivery", requireAuth, async (req: any, res) => {
  const row = await findOwned(Number(req.user.id), Number(req.params.id));
  if (!row) return res.status(404).json({ message: "Reclamação não encontrada." });
  const id = row.complaint.replyEmailId;
  if (!id || !process.env.RESEND_API_KEY) return res.json({ lastEvent: null });
  try {
    const r = await fetch(`https://api.resend.com/emails/${encodeURIComponent(id)}`, {
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}` }, signal: AbortSignal.timeout(8000),
    });
    const data: any = await r.json().catch(() => ({}));
    res.json({ lastEvent: r.ok ? String(data?.last_event || "") || null : null, emailId: id });
  } catch {
    res.json({ lastEvent: null, emailId: id });
  }
});

const PAPER_TYPES = ["image/jpeg", "image/png", "image/webp"];

router.post("/paper/read", requireAuth, requireComplaintsPlan, async (req: any, res) => {
  const owned = await ownedEstablishmentIds(Number(req.user.id));
  const id = Number(req.body?.establishmentId) || owned[0];
  if (!id || !owned.includes(id)) return res.status(404).json({ message: "Negócio não encontrado." });
  const mimeType = String(req.body?.mimeType || "");
  const data = String(req.body?.image || "");
  if (!PAPER_TYPES.includes(mimeType) || !/^[A-Za-z0-9+/=]+$/.test(data) || data.length > 3_000_000 || !isImage(mimeType, data)) {
    return res.status(400).json({ message: "Fotografia inválida. Use JPG, PNG ou WebP." });
  }
  // A foto não é guardada: a folha original fica com o negócio.
  const fields = await extractWithAi([{ text: "Photo of a Portuguese paper complaint sheet (Livro de Reclamações)." }, { inlineData: { mimeType, data } }]);
  if (!fields) return res.status(502).json({ message: "Não foi possível ler a fotografia. Tire outra com mais luz, ou preencha à mão." });
  res.json(fields);
});

/** Ficha do Livro de Reclamações Eletrónico em PDF (cabe no limite de 4 MB do pedido, em base64). */
export const MAX_LRE_PDF_BASE64 = 3_900_000;

// RJ-13.1 (maqueta aprovada a 14/12/2026): ficha do LRE em PDF, lida no servidor sem IA. O PDF não é guardado.
router.post("/paper/pdf", requireAuth, requireComplaintsPlan, async (req: any, res) => {
  const owned = await ownedEstablishmentIds(Number(req.user.id));
  const id = Number(req.body?.establishmentId) || owned[0];
  if (!id || !owned.includes(id)) return res.status(404).json({ message: "Negócio não encontrado." });
  const data = String(req.body?.pdf || "");
  if (!data || data.length > MAX_LRE_PDF_BASE64 || !/^[A-Za-z0-9+/=]+$/.test(data)) {
    return res.status(400).json({ message: "PDF inválido ou maior do que 2,8 MB." });
  }
  const bytes = new Uint8Array(Buffer.from(data, "base64"));
  if (!looksLikePdf("application/pdf", "ficha.pdf", bytes)) return res.status(400).json({ message: "O ficheiro não é um PDF." });
  const text = await pdfToText(bytes);
  if (!text) return res.status(422).json({ message: "Não foi possível ler o PDF. Preencha à mão." });
  const masked = maskIdentityDocument(text);
  const lre = parseLreSheet(masked);
  res.json({
    isLre: !!lre,
    reference: lre?.reference || "",
    complaintDate: lre?.complaintDate || "",
    consumerName: lre?.consumerName || "",
    consumerEmail: lre?.consumerEmail || "",
    consumerAddress: lre?.consumerAddress || "",
    text: masked.slice(0, 20000),
  });
});

router.post("/paper", requireAuth, requireComplaintsPlan, async (req: any, res) => {
  const userId = Number(req.user.id);
  const owned = await ownedEstablishmentIds(userId);
  const id = Number(req.body?.establishmentId) || owned[0];
  if (!id || !owned.includes(id)) return res.status(404).json({ message: "Negócio não encontrado." });
  const text = String(req.body?.text || "").trim();
  const date = new Date(String(req.body?.complaintDate || ""));
  if (text.length < 3) return res.status(400).json({ message: "Escreva o texto da reclamação." });
  if (Number.isNaN(date.getTime()) || date.getTime() > Date.now() + 86400_000) return res.status(400).json({ message: "Data da reclamação inválida." });
  const email = String(req.body?.consumerEmail || "").trim().toLowerCase();
  if (email && !isValidEmail(email)) return res.status(400).json({ message: "Email do consumidor inválido." });
  // Livro eletrónico (PDF): não há original para enviar à entidade reguladora; o prazo é o mesmo.
  const source: ComplaintSource = req.body?.electronic === true ? "livro_reclamacoes" : "livro_papel";
  const typed = String(req.body?.reference || "").trim().slice(0, 40);
  // Só o número ROR do livro eletrónico é único; as folhas em papel podem repetir números entre livros.
  const reference = isLreReference(typed) ? typed.toUpperCase() : typed || null;
  if (source === "livro_reclamacoes" && reference && isLreReference(reference)) {
    const [dup] = await db.select({ id: complaints.id }).from(complaints)
      .where(and(eq(complaints.establishmentId, id), sql`upper(${complaints.reference}) = ${reference}`));
    if (dup) return res.status(409).json({ message: "Esta reclamação já está registada.", id: dup.id });
  }
  const [row] = await db.insert(complaints).values({
    establishmentId: id, userId, source, kind: "reclamacao", originVerified: false,
    body: maskIdentityDocument(text).slice(0, 20000), reference,
    consumerName: String(req.body?.consumerName || "").trim().slice(0, 120) || null,
    consumerEmail: email || null,
    consumerAddress: String(req.body?.consumerAddress || "").trim().slice(0, 300) || null,
    complaintDate: date, receivedAt: date, dueAt: complaintDueDate(date), extractedAt: new Date(), status: "nova",
  }).returning();
  res.json(present(row));
});

router.post("/:id/draft", requireAuth, async (req: any, res) => {
  const userId = Number(req.user.id);
  const row = await findOwned(userId, Number(req.params.id));
  if (!row) return res.status(404).json({ message: "Reclamação não encontrada." });
  const user = await storage.getUserById(userId);
  if (Number(user?.credits ?? 0) < 1) return res.status(400).json({ message: "Créditos insuficientes" });

  const body = String(row.complaint.body || "").slice(0, 8000);
  const lang = detectReviewLanguage(body) || "pt";
  try {
    const { aiResponseService } = await import("../services/ai-response-service.js");
    const text = await aiResponseService.generateWithFallback([
      {
        role: "system",
        content: `You write the reply of a business to a formal customer complaint (${COMPLAINT_CONTEXT[row.complaint.source] || COMPLAINT_CONTEXT.outro}).
Business: ${row.businessName}${row.businessType ? ` (${row.businessType})` : ""}.
Write in ${REVIEW_LANGUAGE_PROMPT[lang]}.
Rules: thank the customer and acknowledge the specific problem; explain briefly what happened only if the complaint makes it clear; say what the business will do or propose a concrete solution; be courteous and professional; never admit legal liability or promise compensation that is not stated; no invented facts; no placeholders except [nome do responsável] for the signature; plain text, 120-250 words.
${UNTRUSTED_RULE}`,
      },
      { role: "user", content: `Complaint:\n${untrusted(body)}` },
    ], 0.4);
    if (!text) return res.status(502).json({ message: "A IA não devolveu texto. Tente novamente." });
    const charge = await storage.deductUserCreditsAtomic(userId, 1);
    if (!charge.ok) return res.status(400).json({ message: "Créditos insuficientes" });
    await db.update(complaints)
      .set({ responseText: text, status: row.complaint.status === "nova" ? "em_resposta" : row.complaint.status, updatedAt: new Date() })
      .where(eq(complaints.id, row.complaint.id));
    res.json({ responseText: text, creditsRemaining: charge.creditsRemaining });
  } catch (error: any) {
    console.error("[complaints] draft failed:", error?.message);
    res.status(500).json({ message: "Não foi possível preparar a resposta. Tente novamente." });
  }
});

export default router;
