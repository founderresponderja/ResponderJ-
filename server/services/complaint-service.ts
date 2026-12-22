// RJ-13.1 / RJ-13.2: caixa de reclamações (base de dados, email e avisos de prazo).

import { randomBytes } from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "../db.js";
import { complaints, establishments, users } from "../../shared/schema.js";
import { sendMail } from "./mailer.js";
import {
  complaintDueDate, complaintsAddress, deadlineAlertContent, deadlineAlertFor, detectComplaintSource,
  extractComplaintReference, newComplaintsToken, type ComplaintSource, type ComplaintStatus,
  TEST_SENDER, detectComplaintKind, extractForwardingCode, findConsumerEmail, isOriginVerified, isTechnicalSource, needsMonthlyTest, provesForwardingRule,
  isLreReference, maskIdentityDocument, parseLreSheet,
} from "./complaint-logic.js";
import { attachmentsText, type InboundAttachment } from "./complaint-attachments.js";
import { htmlToPlainText } from "../utils/plain-text.js";

const MAX_BODY = 20000;
/** Quanto do email se lê à procura do número e dos dados da ficha (o que se guarda é MAX_BODY). */
const MAX_READ = 200_000;

/** Endereço de reclamações do negócio; cria o código na primeira vez. */
export async function getOrCreateComplaintsAddress(establishmentId: number): Promise<string> {
  const [row] = await db.select({ token: establishments.complaintsToken }).from(establishments).where(eq(establishments.id, establishmentId));
  if (row?.token) return complaintsAddress(row.token);
  for (let i = 0; i < 3; i++) {
    const token = newComplaintsToken((n) => randomBytes(n));
    try {
      const [updated] = await db.update(establishments)
        .set({ complaintsToken: token })
        .where(and(eq(establishments.id, establishmentId), sql`${establishments.complaintsToken} IS NULL`))
        .returning({ token: establishments.complaintsToken });
      if (updated?.token) return complaintsAddress(updated.token);
      // Outro pedido criou o código ao mesmo tempo: usar esse.
      const [again] = await db.select({ token: establishments.complaintsToken }).from(establishments).where(eq(establishments.id, establishmentId));
      if (again?.token) return complaintsAddress(again.token);
    } catch {
      // código repetido (muito improvável): tenta outro
    }
  }
  throw new Error("Não foi possível criar o endereço de reclamações.");
}

/**
 * Guarda um email recebido no endereço de reclamações de um negócio.
 * `fetchEmail` vai buscar o corpo à API do Resend (o aviso só traz os metadados).
 */
export async function storeInboundComplaint(input: {
  token: string;
  emailId: string;
  from: string;
  subject: string;
  fetchEmail: (emailId: string) => Promise<{ text?: string; html?: string; created_at?: string; authentication?: { dkim?: string; dmarc?: string } }>;
  /** Anexos do email (só os PDF são lidos). Opcional para quem não tem anexos. */
  fetchAttachments?: (emailId: string) => Promise<InboundAttachment[]>;
  download?: (url: string) => Promise<Uint8Array | null>;
}): Promise<{ stored: boolean; id?: number; reason?: string }> {
  const [est] = await db.select({ id: establishments.id, userId: establishments.userId })
    .from(establishments).where(eq(establishments.complaintsToken, input.token));
  if (!est) return { stored: false, reason: "endereço desconhecido" };
  const now = new Date();
  const early = detectComplaintSource({ from: input.from, subject: input.subject });

  // O email de teste da ligação voltou: a regra no email do negócio funciona. Não é uma reclamação.
  if (early === "teste_ligacao") {
    await db.update(establishments).set({ complaintsLastInboundAt: now, complaintsTestReceivedAt: now }).where(eq(establishments.id, est.id));
    return { stored: false, reason: "teste da ligação" };
  }

  const [dup] = await db.select({ id: complaints.id }).from(complaints).where(eq(complaints.inboundEmailId, input.emailId));
  if (dup) return { stored: false, id: dup.id, reason: "repetido" };

  const email = await input.fetchEmail(input.emailId);
  const emailText = maskIdentityDocument((String(email?.text || "").trim() || htmlToPlainText(email?.html)).slice(0, MAX_READ));
  const attached = input.fetchAttachments && input.download
    ? await attachmentsText(() => input.fetchAttachments!(input.emailId), input.download)
    : "";
  const text = [emailText, attached].filter(Boolean).join("\n\n").slice(0, MAX_BODY);
  const lre = parseLreSheet(attached) ?? parseLreSheet(emailText);

  const source: ComplaintSource = detectComplaintSource({ from: input.from, subject: input.subject, text });
  const reference = lre?.reference ?? extractComplaintReference(`${input.subject}\n${text}`);

  // A mesma reclamação do livro eletrónico (mesmo ROR) já está na caixa, registada à mão a partir do PDF
  // ou vinda noutro email: não criar outra (avisos de prazo a dobrar). Junta-se o email à que existe.
  if (reference && isLreReference(reference)) {
    const [same] = await db.select({ id: complaints.id, inboundEmailId: complaints.inboundEmailId }).from(complaints)
      .where(and(eq(complaints.establishmentId, est.id), sql`upper(${complaints.reference}) = ${reference.toUpperCase()}`));
    if (same) {
      if (!same.inboundEmailId) {
        await db.update(complaints).set({
          inboundEmailId: input.emailId, fromEmail: input.from.slice(0, 320), subject: input.subject.slice(0, 500) || null,
          originVerified: isOriginVerified({ from: input.from, authentication: email?.authentication }), updatedAt: new Date(),
        }).where(eq(complaints.id, same.id));
      }
      await db.update(establishments).set({ complaintsLastInboundAt: now }).where(eq(establishments.id, est.id));
      return { stored: false, id: same.id, reason: "já registada" };
    }
  }
  // A confirmação do Gmail (reconhecida também pelo texto) não prova a regra: chega antes de o filtro existir.
  if (provesForwardingRule(source)) await db.update(establishments).set({ complaintsLastInboundAt: now }).where(eq(establishments.id, est.id));
  const kind = source === "confirmacao_reencaminhamento" ? "reclamacao" : detectComplaintKind({ subject: input.subject, text });
  const receivedAt = email?.created_at ? new Date(email.created_at) : new Date();
  // Elogios e sugestões não têm prazo de resposta.
  const dueAt = isTechnicalSource(source) || kind !== "reclamacao" ? null : complaintDueDate(receivedAt);
  if (source === "confirmacao_reencaminhamento") {
    const code = extractForwardingCode(`${input.subject}\n${text}`);
    if (code) await db.update(establishments).set({ complaintsForwardCode: code }).where(eq(establishments.id, est.id));
  }

  const [row] = await db.insert(complaints).values({
    establishmentId: est.id,
    userId: est.userId,
    source,
    kind,
    originVerified: isOriginVerified({ from: input.from, authentication: email?.authentication }),
    consumerName: lre?.consumerName ?? null,
    consumerEmail: kind === "reclamacao" && source !== "confirmacao_reencaminhamento" ? (lre?.consumerEmail ?? findConsumerEmail(text, [input.from])) : null,
    consumerAddress: lre?.consumerAddress ?? null,
    complaintDate: lre?.complaintDate ? new Date(lre.complaintDate) : null,
    inboundEmailId: input.emailId,
    fromEmail: input.from.slice(0, 320),
    subject: input.subject.slice(0, 500) || null,
    body: text || "(email sem texto)",
    reference,
    receivedAt: Number.isNaN(receivedAt.getTime()) ? new Date() : receivedAt,
    dueAt,
    status: source === "confirmacao_reencaminhamento" ? "arquivada" : "nova",
  }).onConflictDoNothing({ target: complaints.inboundEmailId }).returning({ id: complaints.id });

  return row ? { stored: true, id: row.id } : { stored: false, reason: "repetido" };
}

/** RJ-13.2: avisos de prazo (corre no agendamento diário). Cada aviso sai uma única vez. */
export async function sendComplaintDeadlineAlerts(opts: { now?: Date; deadline: number }) {
  const now = opts.now ?? new Date();
  const baseUrl = process.env.APP_BASE_URL || "https://www.responderja.pt";
  const stats = { checked: 0, sent: 0, failed: 0 };
  const open = await db.select({
    id: complaints.id, source: complaints.source, status: complaints.status, dueAt: complaints.dueAt,
    reference: complaints.reference, userId: complaints.userId, businessName: establishments.name, email: users.email,
  })
    .from(complaints)
    .innerJoin(establishments, eq(complaints.establishmentId, establishments.id))
    .innerJoin(users, eq(complaints.userId, users.id))
    .where(and(inArray(complaints.status, ["nova", "em_resposta"]), sql`${complaints.dueAt} IS NOT NULL`))
    .limit(500);

  for (const c of open) {
    if (Date.now() > opts.deadline) break;
    stats.checked++;
    const alert = deadlineAlertFor({ status: c.status as ComplaintStatus, source: c.source as ComplaintSource, dueAt: c.dueAt }, now);
    if (!alert || !c.email) continue;
    const ref = `${c.id}:${alert}`;
    const { rows: claimed } = await db.execute(sql`
      INSERT INTO email_log (user_id, kind, ref, ok) VALUES (${c.userId}, 'complaint_deadline', ${ref}, false)
      ON CONFLICT (user_id, kind, ref) DO NOTHING RETURNING id`);
    if (!(claimed as any[]).length) continue;
    const content = deadlineAlertContent({
      alert, businessName: c.businessName, source: c.source as ComplaintSource, reference: c.reference, dueAt: c.dueAt!, baseUrl,
    });
    const result = await sendMail({ to: c.email, ...content });
    if (result.ok) {
      await db.execute(sql`UPDATE email_log SET ok = true, sent_at = now() WHERE id = ${(claimed as any[])[0].id}`);
      stats.sent++;
    } else {
      // Falhou: apaga a reserva para voltar a tentar amanhã.
      await db.execute(sql`DELETE FROM email_log WHERE id = ${(claimed as any[])[0].id}`);
      stats.failed++;
    }
  }
  return stats;
}

/** Envia o email de teste da ligação para o email do dono do negócio. A regra deve trazê-lo de volta. */
export async function sendConnectionTest(establishmentId: number): Promise<{ ok: boolean; error?: string; to?: string }> {
  const [row] = await db.select({ name: establishments.name, email: users.email })
    .from(establishments).innerJoin(users, eq(establishments.userId, users.id))
    .where(eq(establishments.id, establishmentId));
  if (!row?.email) return { ok: false, error: "Sem email do negócio." };
  const sentAt = new Date();
  const result = await sendMail({
    from: `Responder Já <${TEST_SENDER}>`,
    to: row.email,
    subject: `Teste da ligação das reclamações — ${row.name}`.slice(0, 200),
    text: `Este é um email de teste do Responder Já para confirmar que a regra de reencaminhamento das reclamações de ${row.name} está a funcionar.\n\nNão precisa de fazer nada: se a regra estiver certa, este email chega sozinho ao Responder Já e a ligação fica verde.`,
    idempotencyKey: `complaints-test-${establishmentId}-${sentAt.toISOString().slice(0, 16)}`,
  });
  if (!result.ok) return { ok: false, error: result.error };
  await db.update(establishments).set({ complaintsTestSentAt: sentAt }).where(eq(establishments.id, establishmentId));
  return { ok: true, to: row.email };
}

/** Teste automático mensal da regra (corre no agendamento diário). */
export async function sendMonthlyConnectionTests(opts: { now?: Date; deadline: number }) {
  const now = opts.now ?? new Date();
  const stats = { checked: 0, sent: 0, failed: 0 };
  const rows = await db.select({
    id: establishments.id, lastInboundAt: establishments.complaintsLastInboundAt, testSentAt: establishments.complaintsTestSentAt,
  }).from(establishments).innerJoin(users, eq(establishments.userId, users.id))
    // RJ-13.7: o Gratuito não tem Livro de Reclamações, por isso não recebe o teste mensal.
    .where(sql`${establishments.complaintsLastInboundAt} IS NOT NULL AND ${users.subscriptionPlan} IS DISTINCT FROM 'trial'`).limit(500);
  for (const r of rows) {
    if (Date.now() > opts.deadline) break;
    stats.checked++;
    if (!needsMonthlyTest(r, now)) continue;
    const result = await sendConnectionTest(r.id);
    if (result.ok) stats.sent++; else stats.failed++;
  }
  return stats;
}