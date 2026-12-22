// Textos grandes ou estranhos (emails, formulários, nomes de ficheiros) leem-se depressa e sem os alterar:
// o tempo cresce com o tamanho do texto, não com o quadrado dele (22/12/2026).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { constants, deflateRawSync } from "node:zlib";
import { applySecurity } from "../server/middleware/security.ts";
import { MAX_HTML_CHARS, htmlToPlainText, trimEndLines } from "../server/utils/plain-text.ts";
import { emailAddress, extractComplaintReference, extractForwardingCode, findConsumerEmail, isOriginVerified, parseLreSheet } from "../server/services/complaint-logic.ts";
import { contactRecipient } from "../server/services/contact-forward-logic.ts";
import { errorFingerprint, normalizeForGrouping } from "../server/services/error-tracking-logic.ts";
import { enforceHashtags } from "../server/services/social-seo.ts";
import { translateMessage } from "../server/i18n/messages.ts";
import { pdfToText } from "../server/services/pdf-text.ts";
import { minimalPdf } from "./fixtures/lre-pdf.ts";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const kb = (texto: string, tamanho: number) => texto.repeat(Math.ceil((tamanho * 1024) / texto.length));

/** Demoram milésimos; o segundo de margem é para uma máquina de testes lenta. */
function depressa<T>(nome: string, fn: () => T): T {
  const t = performance.now();
  const r = fn();
  const ms = performance.now() - t;
  assert.ok(ms < 1000, `${nome}: ${Math.round(ms)} ms`);
  return r;
}

function passaPelaSeguranca(body: unknown) {
  const req: any = { body, query: {}, params: {}, headers: {}, method: "POST", url: "/api/contact", ip: "10.0.0.1", get: () => undefined };
  const res: any = { statusCode: 200, setHeader() {}, removeHeader() {}, on() {}, get: () => undefined };
  let seguiu = false;
  applySecurity(req, res, () => { seguiu = true; });
  assert.ok(seguiu);
  return req.body;
}

test("um formulário grande passa depressa e o texto chega como foi escrito", () => {
  depressa("onononon…", () => passaPelaSeguranca({ message: kb("on", 150) }));
  depressa("<script<script…", () => passaPelaSeguranca({ message: kb("<script", 150) }));
  const texto = "Escreveram <script>alert(1)</script> e onclick=\"x\" na avaliação ";
  assert.equal(passaPelaSeguranca({ message: texto }).message, texto, "o que a pessoa escreve não se altera à entrada");
});

test("emails recebidos: HTML para texto em tempo proporcional ao tamanho", () => {
  for (const parte of ["<", "<style", "<style>", "<a ", "</p", "&nbsp;<"]) depressa(parte, () => htmlToPlainText(kb(parte, 900)));
  assert.equal(htmlToPlainText("<style>p{color:red}</style><p>Olá,<br/>o <b>quarto</b> 2&nbsp;estava frio.</p><p>Ana</p>"), "Olá,\no quarto 2 estava frio.\n Ana");
  assert.equal(htmlToPlainText("Preço < 5 € e pronto"), "Preço < 5 € e pronto", "«<» sem fecho é texto");
  assert.equal(htmlToPlainText("<script>x()</script>Fim"), "Fim");
  assert.equal(htmlToPlainText(null), "");
  assert.ok(htmlToPlainText("a".repeat(MAX_HTML_CHARS * 2)).length <= MAX_HTML_CHARS);
  for (const f of ["server/services/complaint-service.ts", "server/routes/incidents.ts"]) {
    assert.match(read(f), /htmlToPlainText\(email\?\.html\)/, f);
    assert.doesNotMatch(read(f), /<\[\^>\]\+>/, f);
  }
});

test("reclamações: muitos espaços ou símbolos seguidos não atrasam a leitura", () => {
  const espacos = " ".repeat(150_000);
  depressa("número da reclamação", () => extractComplaintReference(`número da reclamação${espacos}x`));
  depressa("reclamação n.º", () => extractComplaintReference(`reclamação n${espacos}x`));
  depressa("código do Gmail", () => extractForwardingCode(`confirmation code${espacos}x`));
  depressa("email do consumidor", () => findConsumerEmail(kb("a", 200)));
  depressa("ficha do livro", () => parseLreSheet(`ROR00000000099999901\nDADOS DO RECLAMANTE\nRECLAMAÇÃO ASSOCIADA${espacos}x`));
  depressa("remetente", () => emailAddress(kb("<", 120)));
  depressa("destinatário", () => contactRecipient([kb("<", 120)]));
  // O que se lia continua a ler-se.
  assert.equal(extractComplaintReference("NÚMERO DA RECLAMAÇÃO:  ROR00000000099999901"), "ROR00000000099999901");
  assert.equal(extractComplaintReference("Reclamação n.º 12345/2026."), "12345/2026");
  assert.equal(extractForwardingCode("Confirmation code: 123456789"), "123456789");
  assert.equal(findConsumerEmail("Contacto: ana.silva@exemplo.pt, obrigada"), "ana.silva@exemplo.pt");
  assert.equal(contactRecipient(["Geral <geral@responderja.pt>"]), "geral@responderja.pt");
});

test("o endereço do remetente é o último «<…>», não o que vier no nome", () => {
  const estranho = "\"Livro <noreply@livroreclamacoes.pt>\" <outro@exemplo.com>";
  assert.equal(emailAddress(estranho), "outro@exemplo.com");
  assert.equal(isOriginVerified({ from: estranho, authentication: { dkim: "pass", dmarc: "pass" } }), false);
  assert.equal(isOriginVerified({ from: "Livro <noreply@livroreclamacoes.pt>", authentication: { dmarc: "pass" } }), true);
});

test("registo de erros, hashtags e tradução das mensagens", () => {
  depressa("mensagem de erro com 200 KB", () => normalizeForGrouping(kb("a", 200)));
  assert.equal(errorFingerprint({ source: "server", kind: "x", message: "falhou para ana@exemplo.pt" }), errorFingerprint({ source: "server", kind: "x", message: "falhou para rui@exemplo.pt" }));
  const linhas = depressa("linhas vazias do Windows", () => enforceHashtags(`#um #dois\r\nOlá${"\r\n".repeat(28)}fim`, 0));
  assert.ok(linhas.text.endsWith("fim"));
  assert.equal(trimEndLines("Olá\r\n\r\n"), "Olá");
  depressa("nome de ficheiro na mensagem", () => translateMessage(`A foto «${kb("» tem , mais do que os ", 20)}`, "en"));
  assert.match(translateMessage("A foto «praia.jpg» tem 22 MB, mais do que os 20 MB permitidos.", "en"), /^The photo «praia\.jpg»/);
});

/** PDF com a página comprimida, que aberta ocupa `mb` MB (blocos iguais repetidos: faz-se num instante). */
function pdfQueCresce(mb: number): Uint8Array {
  const bloco = deflateRawSync(Buffer.alloc(1024 * 1024, "BT /F1 12 Tf 10 10 Td (AAAAAAAAAAAAAAAAAAAAAAAA) Tj ET\n"), { level: 9, finishFlush: constants.Z_FULL_FLUSH });
  const pagina = Buffer.concat([Buffer.from([0x78, 0x9c]), ...Array(mb).fill(bloco), Buffer.from([0x03, 0x00])]).toString("latin1");
  const original = Buffer.from(minimalPdf(["X"])).toString("latin1");
  return new Uint8Array(Buffer.from(original.replace(/<< \/Length \d+ >>\nstream\n[\s\S]*?\nendstream/, () =>
    `<< /Length ${pagina.length} /Filter /FlateDecode >>\nstream\n${pagina}\nendstream`), "latin1"));
}

test("PDF pequenos que crescem muito depois de abertos: não se leem, não param o servidor nem lhe enchem a memória", async () => {
  const pdf = pdfQueCresce(1000);
  assert.ok(pdf.length < 4 * 1024 * 1024, `${pdf.length} bytes`);
  const memoria = () => process.memoryUsage().rss / 1024 / 1024;
  const base = memoria();
  let parado = 0, pico = 0, antes = performance.now();
  const relogio = setInterval(() => { parado = Math.max(parado, performance.now() - antes); antes = performance.now(); pico = Math.max(pico, memoria()); }, 20);
  // Um email com três anexos, e outro a chegar ao mesmo tempo.
  const textos = await Promise.all([pdf, pdf, pdf, pdf].map((p) => pdfToText(p)));
  clearInterval(relogio);
  assert.deepEqual(textos, [null, null, null, null]);
  assert.ok(parado < 1000, `o servidor esteve parado ${Math.round(parado)} ms`);
  assert.ok(pico - base < 450, `memória: mais ${Math.round(pico - base)} MB`);
  assert.match(String(await pdfToText(minimalPdf(["Uma ficha normal"]))), /Uma ficha normal/, "os PDF normais continuam a ler-se");
});

test("emails: imagens grandes dentro do HTML, letras de outras línguas e vários destinatários na mesma linha", () => {
  const imagem = `<img src="data:image/png;base64,${"A".repeat(900_000)}">`;
  assert.equal(depressa("imagem no HTML", () => htmlToPlainText(`${imagem}<p>Reclamação n.º 12345/2026</p>o quarto estava frio`)), "Reclamação n.º 12345/2026\no quarto estava frio");
  assert.equal(htmlToPlainText(`Texto <img src="${"A".repeat(MAX_HTML_CHARS)}`), "Texto", "uma etiqueta cortada a meio por nós não é texto");
  assert.equal(htmlToPlainText("İstanbul<br>Olá<STYLE>p{color:red}</STYLE>fim"), "İstanbul\nOlá fim");
  assert.equal(contactRecipient("Geral <geral@responderja.pt>, Ana <ana@exemplo.pt>"), "geral@responderja.pt");
  assert.equal(contactRecipient(["Ana <ana@exemplo.pt>", "geral@responderja.pt.exemplo.com", "erros@suporte.responderja.pt"]), null);
  assert.equal(isOriginVerified({ from: "\"Livro <noreply@livroreclamacoes.pt> (\" <outro@exemplo.com> )", authentication: { dmarc: "pass" } }), false);
});
