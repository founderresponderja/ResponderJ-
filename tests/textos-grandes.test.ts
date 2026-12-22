// Textos grandes ou estranhos (emails, formulários, nomes de ficheiros) leem-se depressa e sem os alterar:
// o tempo cresce com o tamanho do texto, não com o quadrado dele (22/12/2026).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applySecurity } from "../server/middleware/security.ts";
import { MAX_HTML_CHARS, htmlToPlainText, trimEndLines } from "../server/utils/plain-text.ts";
import { emailAddress, extractComplaintReference, extractForwardingCode, findConsumerEmail, isOriginVerified, parseLreSheet } from "../server/services/complaint-logic.ts";
import { contactRecipient } from "../server/services/contact-forward-logic.ts";
import { errorFingerprint, normalizeForGrouping } from "../server/services/error-tracking-logic.ts";
import { enforceHashtags } from "../server/services/social-seo.ts";
import { translateMessage } from "../server/i18n/messages.ts";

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
