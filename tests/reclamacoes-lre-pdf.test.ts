// RJ-13.1: ficha do Livro de Reclamações Eletrónico (modelo enviado pelo Luís a 14/12/2026).
// Antes: número ROR não lido (null), origem «outro» (sem prazo legal) e PDF anexado ignorado.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  detectComplaintSource, extractComplaintReference, isLegalDeadline, maskIdentityDocument, parseLreSheet,
} from "../server/services/complaint-logic.ts";
import { looksLikePdf, pdfToText } from "../server/services/pdf-text.ts";
import { LRE_SHEET_LINES, minimalPdf } from "./fixtures/lre-pdf.ts";

const sheet = LRE_SHEET_LINES.join("\n");

test("número ROR da ficha, e não o da reclamação associada", () => {
  assert.equal(extractComplaintReference(sheet), "ROR00000000099999901");
  // Só com a reclamação associada no texto, não a confunde com o número desta.
  assert.equal(extractComplaintReference("RECLAMAÇÃO ASSOCIADA\nROR00000000099999900"), null);
  // O formato antigo continua a funcionar.
  assert.equal(extractComplaintReference("Reclamação n.º 12345/2026"), "12345/2026");
});

test("a ficha conta como Livro de Reclamações (prazo legal de 15 dias úteis)", () => {
  const source = detectComplaintSource({ from: "dono@restaurante.pt", subject: "Fwd: reclamação", text: sheet });
  assert.equal(source, "livro_reclamacoes");
  assert.equal(isLegalDeadline(source), true);
});

test("lê os dados do reclamante da ficha", () => {
  assert.deepEqual(parseLreSheet(sheet), {
    reference: "ROR00000000099999901",
    associatedReference: "ROR00000000099999900",
    consumerName: "Maria Teste Exemplo",
    consumerEmail: "maria.teste@example.com",
    consumerAddress: "Rua do Exemplo, 10, 1000-001 Lisboa",
    complaintDate: "2026-12-01",
  });
  assert.equal(parseLreSheet("Uma reclamação qualquer sem ficha."), null);
});

test("o número do Cartão de Cidadão não é guardado (minimização RGPD)", () => {
  const masked = maskIdentityDocument(sheet);
  assert.doesNotMatch(masked, /12345678/);
  assert.match(masked, /Cartão de Cidadão Português\n\[número do documento não guardado\]/);
  assert.match(masked, /999999990/, "o resto da ficha fica igual");
});

test("o PDF anexado é lido no servidor e dá a mesma ficha", async () => {
  const bytes = minimalPdf(LRE_SHEET_LINES);
  assert.equal(looksLikePdf("application/pdf", "ficha.pdf", bytes), true);
  assert.equal(looksLikePdf("application/pdf", "falso.pdf", new TextEncoder().encode("<html>")), false);
  const text = await pdfToText(bytes);
  assert.ok(text);
  assert.equal(parseLreSheet(text!)?.reference, "ROR00000000099999901");
});

test("a caixa de reclamações lê os PDF anexados e guarda os dados da ficha", async () => {
  const { attachmentsText } = await import("../server/services/complaint-attachments.ts");
  const bytes = minimalPdf(LRE_SHEET_LINES);
  const text = await attachmentsText(
    async () => [
      { filename: "ROR00000000099999901.pdf", content_type: "application/pdf", size: bytes.length, download_url: "https://x/1" },
      { filename: "foto.jpg", content_type: "image/jpeg", size: 10, download_url: "https://x/2" },
    ],
    async (url) => (url === "https://x/1" ? bytes : null),
  );
  assert.match(text, /--- Anexo ROR00000000099999901\.pdf ---/);
  assert.doesNotMatch(text, /foto\.jpg/, "só os PDF são lidos");
  assert.doesNotMatch(text, /12345678/, "o número do documento não fica no texto");
  assert.equal(parseLreSheet(text)?.consumerName, "Maria Teste Exemplo");

  const service = readFileSync(new URL("../server/services/complaint-service.ts", import.meta.url), "utf8");
  assert.match(service, /consumerName: lre\?\.consumerName/);
  assert.match(service, /const reference = lre\?\.reference \?\? extractComplaintReference/);
  const webhook = readFileSync(new URL("../server/routes/incidents.ts", import.meta.url), "utf8");
  assert.match(webhook, /fetchAttachments: async \(id\) =>/, "o webhook passa os anexos à caixa de reclamações");
});

test("se a lista de anexos falhar, a reclamação diz que os anexos não foram lidos", async () => {
  const { attachmentsText } = await import("../server/services/complaint-attachments.ts");
  const text = await attachmentsText(async () => { throw new Error("429"); }, async () => null);
  assert.match(text, /Anexos: não foi possível ler/);
});

test("o PDF lê-se à parte, que é sempre fechado no fim (memória da função), e o download tem tempo-limite", () => {
  const pdfText = readFileSync(new URL("../server/services/pdf-text.ts", import.meta.url), "utf8");
  assert.match(pdfText, /finally\([^\n]*worker\.terminate\(\)/);
  const webhook = readFileSync(new URL("../server/routes/incidents.ts", import.meta.url), "utf8");
  assert.match(webhook, /fetch\(url, \{ signal: AbortSignal\.timeout\(15_000\) \}\)/);
});

test("nenhum número ROR fora dos inventados no código", () => {
  const logic = readFileSync(new URL("../server/services/complaint-logic.ts", import.meta.url), "utf8");
  for (const m of logic.matchAll(/ROR\d{12,20}/g)) assert.match(m[0], /^ROR0+9{5,}\d\d$/);
});
