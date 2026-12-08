// Reclamações: carta ao consumidor e prova de envio, para imprimir ou guardar em PDF
// (o diálogo de impressão do browser tem «Guardar como PDF»). Sem bibliotecas.

const esc = (s: string) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const para = (s: string) => esc(s).replace(/\n/g, '<br>');

const PAGE_CSS = `@page{size:A4;margin:22mm 20mm}body{font-family:Georgia,'Times New Roman',serif;font-size:11.5pt;line-height:1.5;color:#111}
h1{font-size:13pt;margin:0 0 14pt}.muted{color:#555;font-size:10pt}.box{border:1px solid #bbb;padding:10pt;margin:12pt 0}
.right{text-align:right}.sign{margin-top:40pt}table{border-collapse:collapse;width:100%}td{padding:3pt 6pt;vertical-align:top}td:first-child{width:34%;color:#555}`;

export interface LetterInput {
  businessName: string;
  consumerName: string | null;
  consumerAddress: string | null;
  reference: string | null;
  text: string;
  date: Date;
  locale: string;
}

export function letterHtml(input: LetterInput): string {
  const day = input.date.toLocaleDateString(input.locale, { day: 'numeric', month: 'long', year: 'numeric' });
  return `<!doctype html><html lang="pt-PT"><head><meta charset="utf-8"><title>Carta — ${esc(input.businessName)}</title><style>${PAGE_CSS}</style></head><body>
<p><b>${esc(input.businessName)}</b></p>
<div style="margin:18pt 0 18pt 55%">${esc(input.consumerName || '')}<br>${para(input.consumerAddress || '')}</div>
<p class="right">${esc(day)}</p>
<h1>Assunto: Resposta à sua reclamação${input.reference ? ` n.º ${esc(input.reference)}` : ''}</h1>
<p>${para(input.text)}</p>
<p class="sign">______________________________<br>${esc(input.businessName)}</p>
</body></html>`;
}

export interface ProofInput {
  businessName: string;
  reference: string | null;
  receivedAt: string;
  dueAt: string | null;
  sentTo: string;
  copyTo: string | null;
  sentAt: string;
  emailId: string | null;
  delivery: string | null;
  text: string;
  locale: string;
}

export function proofHtml(input: ProofInput): string {
  const dt = (iso: string | null) => (iso ? new Date(iso).toLocaleString(input.locale, { dateStyle: 'short', timeStyle: 'medium', timeZone: 'Europe/Lisbon' }) : '—');
  const d = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(input.locale, { timeZone: 'UTC' }) : '—');
  return `<!doctype html><html lang="pt-PT"><head><meta charset="utf-8"><title>Prova de resposta — ${esc(input.businessName)}</title><style>${PAGE_CSS}</style></head><body>
<h1>Prova de resposta a reclamação</h1>
<table>
<tr><td>Negócio</td><td>${esc(input.businessName)}</td></tr>
<tr><td>Reclamação</td><td>${input.reference ? `n.º ${esc(input.reference)}` : '—'}</td></tr>
<tr><td>Recebida a</td><td>${d(input.receivedAt)}</td></tr>
<tr><td>Último dia do prazo</td><td>${d(input.dueAt)}</td></tr>
<tr><td>Resposta enviada a</td><td>${esc(input.sentTo)}</td></tr>
<tr><td>Cópia para</td><td>${esc(input.copyTo || '—')}</td></tr>
<tr><td>Data e hora do envio</td><td>${dt(input.sentAt)} (hora de Lisboa)</td></tr>
<tr><td>Estado da entrega</td><td>${esc(input.delivery || 'enviado')}</td></tr>
<tr><td>Identificador do envio</td><td>${esc(input.emailId || '—')}</td></tr>
</table>
<div class="box"><b>Texto enviado</b><br><br>${para(input.text)}</div>
<p class="muted">Documento gerado pelo Responder Já a partir do registo do envio.</p>
</body></html>`;
}

/** Abre o documento numa janela nova e pede a impressão (onde se pode escolher «Guardar como PDF»). */
export function printHtml(html: string): boolean {
  const w = window.open('', '_blank');
  if (!w) return false;
  w.document.open();
  w.document.write(html);
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 300);
  return true;
}

/** Reduz a foto da folha antes de a enviar (até 1600 px, JPEG), para caber no pedido. */
export async function shrinkPhoto(file: File, maxSide = 1600): Promise<{ data: string; mimeType: string }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('image'));
      i.src = url;
    });
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    return { data: dataUrl.split(',')[1], mimeType: 'image/jpeg' };
  } finally {
    URL.revokeObjectURL(url);
  }
}
