// RJ-13.1 · Registar reclamação: ficha do Livro de Reclamações Eletrónico em PDF (maqueta aprovada a 14/12/2026).
// Antes: só fotografias; um PDF registado à mão ficava como «papel», com o aviso errado de enviar o original à ASAE.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const route = read("server/routes/complaints.ts");
const dialog = read("components/PaperComplaintDialog.tsx");
const page = read("components/ComplaintsPage.tsx");

const handler = (path: string) => {
  const start = route.indexOf(`router.post("${path}"`);
  assert.ok(start >= 0, `rota ${path} em falta`);
  const end = route.indexOf("router.", start + 10);
  return route.slice(start, end < 0 ? undefined : end);
};

test("rota /paper/pdf lê o PDF no servidor, sem IA, e tira o n.º do documento", () => {
  const h = handler("/paper/pdf");
  assert.match(h, /ownedEstablishmentIds/, "só para negócios da pessoa");
  assert.match(h, /pdfToText\(bytes\)/);
  assert.match(h, /maskIdentityDocument\(text\)/);
  assert.match(h, /parseLreSheet\(masked\)/);
  assert.doesNotMatch(h, /extractWithAi|generateContent/, "o PDF não vai para a IA");
});

test("o PDF cabe no limite do pedido (4 MB em base64)", () => {
  const maxB64 = Number(route.match(/MAX_LRE_PDF_BASE64 = ([\d_]+)/)![1].replace(/_/g, ""));
  const maxBytes = Number(dialog.match(/MAX_LRE_PDF_BYTES = ([\d_]+)/)![1].replace(/_/g, ""));
  assert.ok(Math.ceil(maxBytes / 3) * 4 <= maxB64, "o limite do ecrã tem de caber no do servidor");
  assert.ok(maxB64 < 4 * 1024 * 1024 - 2000, "e o do servidor no limite do express.json");
  for (const entry of ["api/index.ts", "server/index.ts"]) {
    assert.match(read(entry), /\/api\/complaints\/paper['"], express\.json\(\{ limit: ['"]4mb['"] \}\)/, `${entry}: 4 MB para /paper/*`);
  }
});

test("guardar: livro eletrónico fica como Livro de Reclamações, sem duplicar o mesmo número", () => {
  const h = handler("/paper");
  assert.match(h, /req\.body\?\.electronic === true \? "livro_reclamacoes" : "livro_papel"/);
  assert.match(h, /status\(409\)/);
  assert.match(h, /body: maskIdentityDocument\(text\)/);
});

test("ecrã: botão «Registar reclamação» e separadores papel/PDF com o aviso certo (PT/EN/ES)", () => {
  assert.match(page, /t\('Registar reclamação', 'Record a complaint', 'Registrar reclamación'\)/);
  assert.doesNotMatch(page, /Fotografar folha do livro em papel/);
  assert.match(dialog, /t\('Folha em papel \(foto\)', 'Paper sheet \(photo\)', 'Hoja en papel \(foto\)'\)/);
  assert.match(dialog, /t\('Livro eletrónico \(PDF\)', 'Electronic book \(PDF\)', 'Libro electrónico \(PDF\)'\)/);
  assert.match(dialog, /accept="application\/pdf,\.pdf"/);
  assert.match(dialog, /electronic: mode === 'pdf'/);
  assert.match(dialog, /No livro eletrónico não há original para enviar/);
  assert.match(dialog, /aria-pressed=\{mode === 'pdf'\}/);
});

// Revisão do PR #150.
test("só o número ROR é único: folhas em papel podem repetir números entre livros", async () => {
  const { isLreReference } = await import("../server/services/complaint-logic.ts");
  assert.equal(isLreReference("ROR00000000099999901"), true);
  assert.equal(isLreReference("ror00000000099999901"), true);
  assert.equal(isLreReference("123"), false);
  const h = handler("/paper");
  assert.match(h, /source === "livro_reclamacoes" && reference && isLreReference\(reference\)/);
  assert.match(h, /upper\(\$\{complaints\.reference\}\) = \$\{reference\}/, "maiúsculas e minúsculas contam como o mesmo número");
});

test("o email do LRE que chega depois da ficha registada à mão não cria outra reclamação", () => {
  const service = read("server/services/complaint-service.ts");
  assert.match(service, /if \(reference && isLreReference\(reference\)\)[\s\S]*?return \{ stored: false, id: same\.id, reason: "já registada" \}/);
  assert.ok(service.indexOf('reason: "já registada"') < service.indexOf("db.insert(complaints)"), "a verificação vem antes de inserir");
});

test("PDF que falha limpa os campos do PDF anterior", () => {
  const start = dialog.indexOf("const readPdf");
  const catchBlock = dialog.slice(dialog.indexOf("} catch (e: any) {", start), dialog.indexOf("} finally {", start));
  assert.match(catchBlock, /setF\(\{ reference: '', complaintDate: ''/);
});

test("a ficha registada à mão não aparece como email por confirmar nem como lida pela IA", () => {
  const detail = read("components/ComplaintDetail.tsx");
  assert.match(detail, /const manual = !item\.fromEmail;/);
  assert.match(detail, /!technical && !manual && TRUSTED_SOURCES\.includes\(item\.source\)/);
  assert.match(detail, /\{manual \? t\('Dados do consumidor'/);
  assert.match(detail, /t\('Ficha do livro eletrónico \(PDF\), registada à mão', 'Electronic book sheet \(PDF\), recorded by hand', 'Hoja del libro electrónico \(PDF\), registrada a mano'\)/);
});
