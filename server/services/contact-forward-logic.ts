/**
 * Email de contacto geral (decisão do Luís, 30/11/2026, opção B): os emails para qualquer
 * endereço @responderja.pt (ex.: geral@responderja.pt) chegam ao Resend e são reencaminhados
 * para CONTACT_FORWARD_TO (por omissão founder.responderja@gmail.com), com «Responder a» o remetente.
 * Os endereços do subdomínio suporte.responderja.pt (erros, reclamações) não passam por aqui.
 */
export const CONTACT_DOMAIN = "responderja.pt";
export const DEFAULT_CONTACT_FORWARD_TO = "founder.responderja@gmail.com";
export const MAX_FORWARD_ATTACHMENTS = 10;

const addressOf = (v: unknown) => {
  const s = String(v ?? "").slice(-1000).trim().toLowerCase();
  const m = s.match(/<([^<>]{1,320})>$/);
  return (m ? m[1] : s).trim();
};

/** O endereço @responderja.pt (domínio principal) a que o email foi enviado, ou null. */
export function contactRecipient(recipients: unknown): string | null {
  const list = Array.isArray(recipients) ? recipients : [recipients];
  for (const r of list) {
    const a = addressOf(r);
    if (a.endsWith(`@${CONTACT_DOMAIN}`) && /^[a-z0-9._%+-]+@responderja\.pt$/.test(a)) return a;
  }
  return null;
}

/** Para onde reencaminhar (variável da Vercel ou o endereço decidido). */
export function forwardTarget(env: Record<string, string | undefined>): string {
  const v = String(env.CONTACT_FORWARD_TO || "").trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? v : DEFAULT_CONTACT_FORWARD_TO;
}

export interface ForwardInput {
  emailId: string;
  recipient: string;
  from: string;
  subject: string;
  text: string;
  html: string;
  attachments: Array<{ filename?: string | null; download_url?: string | null; size?: number | null }>;
}

/** O pedido ao Resend para reencaminhar (sem enviar). Anexos pelo endereço de download do Resend. */
export function buildForward(input: ForwardInput, sender: string, to: string) {
  const fromLabel = input.from || "remetente desconhecido";
  const header = `Email recebido em ${input.recipient}, enviado por ${fromLabel}. Responda a este email para responder ao remetente.`;
  const attachments = input.attachments
    .filter((a) => a?.download_url)
    .slice(0, MAX_FORWARD_ATTACHMENTS)
    .map((a) => ({ path: String(a.download_url), filename: String(a.filename || "anexo") }));
  return {
    from: sender,
    to: [to],
    reply_to: input.from ? [input.from] : undefined,
    subject: `[${input.recipient}] ${input.subject || "(sem assunto)"}`.slice(0, 250),
    text: `${header}\n\n${input.text || "(email sem texto)"}`,
    html: input.html
      ? `<p style="font-family:Arial,sans-serif;font-size:13px;color:#555">${header.replace(/[<>&]/g, "")}</p><hr>${input.html}`
      : undefined,
    ...(attachments.length ? { attachments } : {}),
  };
}
