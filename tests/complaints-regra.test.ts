// Reclamações (maqueta aprovada a 08/12/2026): regra no email do negócio, origem verificada,
// dados do consumidor, resposta com prova, carta e folha em papel.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  TEST_SENDER, TRUSTED_SENDER_DOMAINS, buildReplyEmail, connectionState, deadlineAlertFor, detectComplaintKind,
  detectComplaintSource, emailAddress, findConsumerEmail, isLegalDeadline, isOriginVerified, isValidEmail, needsMonthlyTest, parseExtraction,
} from "../server/services/complaint-logic.ts";
import { toolNamesFor, destinationsFor } from "../server/sofia/sofia-logic.ts";
import { knowledgeFor } from "../server/sofia/knowledge.ts";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const DAY = 24 * 3600_000;

test("o email de teste da ligação é reconhecido (mesmo com nome) e não conta como reclamação", () => {
  assert.equal(detectComplaintSource({ from: `Responder Já <${TEST_SENDER}>` }), "teste_ligacao");
  assert.equal(detectComplaintSource({ from: "noreply@livroreclamacoes.pt", subject: "Nova reclamação" }), "livro_reclamacoes");
  assert.equal(emailAddress("Ana <ANA@Exemplo.pt>"), "ana@exemplo.pt");
  assert.equal(deadlineAlertFor({ status: "nova", source: "teste_ligacao", dueAt: new Date() }, new Date()), null);
});

test("elogios e sugestões do Livro de Reclamações não têm prazo", () => {
  assert.equal(detectComplaintKind({ subject: "Livro de Reclamações: novo Elogio" }), "elogio");
  assert.equal(detectComplaintKind({ subject: "Nova sugestão registada" }), "sugestao");
  assert.equal(detectComplaintKind({ subject: "Nova reclamação n.º 2026/1" }), "reclamacao");
});

test("origem verificada só com domínio da plataforma E assinatura válida (não pelo texto do email)", () => {
  assert.equal(isOriginVerified({ from: "Livro <noreply@livroreclamacoes.pt>", authentication: { dkim: "pass" } }), true);
  assert.equal(isOriginVerified({ from: "x@mail.livroreclamacoes.pt", authentication: { dmarc: "pass" } }), true);
  assert.equal(isOriginVerified({ from: "noreply@livroreclamacoes.pt", authentication: { dkim: "fail", dmarc: "fail" } }), false, "assinatura falhada");
  assert.equal(isOriginVerified({ from: "noreply@livroreclamacoes.pt", authentication: null }), false);
  assert.equal(isOriginVerified({ from: "noreply@livroreclamacoes.pt.falso.com", authentication: { dkim: "pass" } }), false, "domínio parecido");
  assert.equal(isOriginVerified({ from: "alguem@gmail.com", authentication: { dkim: "pass", dmarc: "pass" } }), false, "remetente qualquer");
  assert.deepEqual([...TRUSTED_SENDER_DOMAINS], ["livroreclamacoes.pt", "portaldaqueixa.com"]);
});

test("estado da ligação: por ligar, a verificar, ligado e teste que não voltou em 24 horas", () => {
  const now = new Date("2026-12-08T15:00:00Z");
  const ago = (h: number) => new Date(now.getTime() - h * 3600_000);
  assert.equal(connectionState({ lastInboundAt: null, testSentAt: null, testReceivedAt: null }, now), "por_ligar");
  assert.equal(connectionState({ lastInboundAt: null, testSentAt: ago(0.1), testReceivedAt: null }, now), "a_verificar");
  assert.equal(connectionState({ lastInboundAt: ago(0.05), testSentAt: ago(0.1), testReceivedAt: ago(0.05) }, now), "ligado");
  assert.equal(connectionState({ lastInboundAt: ago(500), testSentAt: ago(25), testReceivedAt: ago(800) }, now), "sem_resposta");
  assert.equal(connectionState({ lastInboundAt: ago(5), testSentAt: null, testReceivedAt: null }, now), "ligado", "uma reclamação real também prova a regra");
});

test("teste automático: só a quem já ligou, no máximo de 30 em 30 dias", () => {
  const now = new Date("2026-12-08T03:00:00Z");
  assert.equal(needsMonthlyTest({ lastInboundAt: null, testSentAt: null }, now), false);
  assert.equal(needsMonthlyTest({ lastInboundAt: new Date(now.getTime() - DAY), testSentAt: null }, now), true);
  assert.equal(needsMonthlyTest({ lastInboundAt: new Date(now.getTime() - DAY), testSentAt: new Date(now.getTime() - 29 * DAY) }, now), false);
  assert.equal(needsMonthlyTest({ lastInboundAt: new Date(now.getTime() - DAY), testSentAt: new Date(now.getTime() - 30 * DAY) }, now), true);
});

test("email do consumidor: ignora a plataforma, o Responder Já e o negócio", () => {
  const text = "De: noreply@livroreclamacoes.pt\nOperador: geral@restaurantemare.pt\nReclamante: Ana Martins (ana.martins@exemplo.pt)";
  assert.equal(findConsumerEmail(text, ["geral@restaurantemare.pt"]), "ana.martins@exemplo.pt");
  assert.equal(findConsumerEmail("só reclamacoes-abc@suporte.responderja.pt"), null);
});

test("dados lidos pela IA: campos vazios, emails e datas inválidos ficam de fora", () => {
  const ok = parseExtraction(JSON.stringify({ consumerName: " Ana  Martins ", consumerEmail: "Ana@Exemplo.PT", consumerAddress: "", reference: "2026/481537", complaintDate: "2026-12-06", text: "Prato frio." }));
  assert.deepEqual(ok, { consumerName: "Ana Martins", consumerEmail: "ana@exemplo.pt", consumerAddress: null, reference: "2026/481537", complaintDate: "2026-12-06", text: "Prato frio." });
  const bad = parseExtraction(JSON.stringify({ consumerEmail: "não indicado", complaintDate: "06/12/2026", consumerName: "null" }));
  assert.equal(bad.consumerEmail, null);
  assert.equal(bad.complaintDate, null);
  assert.equal(bad.consumerName, null);
  assert.deepEqual(parseExtraction("lixo"), { consumerName: null, consumerEmail: null, consumerAddress: null, reference: null, complaintDate: null, text: null });
  assert.equal(isValidEmail("a@b.pt"), true);
  assert.equal(isValidEmail("a@b"), false);
});

test("resposta em nome do negócio: respostas vão para o negócio, sem injetar cabeçalhos", () => {
  const m = buildReplyEmail({ businessName: 'Maré "<x>"\r\nBcc: y@z.pt', businessEmail: "geral@restaurantemare.pt", text: "Olá", reference: "2026/1", kind: "reclamacao" });
  assert.ok(!/[\r\n<>"]/.test(m.from.replace(/ <respostas@responderja\.pt>$/, "")), m.from);
  assert.match(m.from, /via Responder Já <respostas@responderja\.pt>$/);
  assert.equal(m.replyTo, "geral@restaurantemare.pt");
  assert.match(m.subject, /^Resposta à sua reclamação n\.º 2026\/1/);
  assert.match(buildReplyEmail({ businessName: "Maré", businessEmail: "", text: "x", reference: null, kind: "elogio" }).subject, /^Resposta ao seu elogio — Maré$/);
});

test("folha em papel: prazo legal; o original tem de seguir para a ASAE", () => {
  assert.equal(isLegalDeadline("livro_papel"), true);
  assert.equal(isLegalDeadline("portal_queixa"), false);
});

test("rotas: só a própria conta, email válido antes de enviar, foto da folha não é guardada", () => {
  const src = read("server/routes/complaints.ts");
  for (const route of ["/:id/extract", "/:id/send", "/:id/delivery", "/:id/draft"]) {
    const body = src.slice(src.indexOf(`"${route}"`), src.indexOf("});", src.indexOf(`"${route}"`)));
    assert.match(body, /findOwned\(/, `${route} confirma o dono`);
  }
  const send = src.slice(src.indexOf('"/:id/send"'));
  assert.ok(send.indexOf("isValidEmail(to)") < send.indexOf("sendMail("), "valida o email antes de enviar");
  assert.match(send, /idempotencyKey/);
  const paperRead = src.slice(src.indexOf('"/paper/read"'), src.indexOf('router.post("/paper",'));
  assert.ok(!/db\.(insert|update)/.test(paperRead), "a foto da folha não é guardada");
  assert.match(src, /Date\.now\(\) - est\.sentAt\.getTime\(\) < 120_000/, "um teste de 2 em 2 minutos");
  assert.match(read("api/index.ts"), /"\/api\/complaints\/paper", express\.json\(\{ limit: "4mb" \}\)/);
});

test("envio de email: remetente, resposta e cópia passam para o Resend", () => {
  const src = read("server/services/mailer.ts");
  assert.match(src, /reply_to: input\.replyTo/);
  assert.match(src, /cc: input\.cc/);
  assert.match(src, /"Idempotency-Key": input\.idempotencyKey/);
});

test("o filtro mostrado ao cliente e o que a Sofia ensina usam os mesmos remetentes do servidor", () => {
  const filter = `${TRUSTED_SENDER_DOMAINS.join(" OR ")} OR ${TEST_SENDER}`;
  assert.match(read("components/ComplaintsConnection.tsx"), new RegExp(`FILTER_FROM = '${filter.replace(/[.]/g, "\\.")}'`));
  const k = knowledgeFor("customer");
  assert.ok(k.includes(filter), "a Sofia ensina o mesmo filtro");
  assert.match(k, /«Redirecionar para»/);
  assert.match(k, /Microsoft 365/);
  assert.ok(toolNamesFor("customer").includes("complaints_connection"));
  assert.ok(!toolNamesFor("operator").includes("complaints_connection"));
  assert.ok("complaints" in destinationsFor("customer"));
});

test("migração e esquema têm as mesmas colunas novas", () => {
  const sql = read("migrations/20261208_01_complaints_reply_and_connection.sql");
  const schema = read("shared/schema.ts");
  for (const col of ["kind", "origin_verified", "consumer_name", "consumer_email", "consumer_address", "complaint_date", "extracted_at", "reply_channel", "reply_to", "reply_sent_at", "reply_email_id", "letter_sent_at", "platform_marked_at", "regulator_sent_at", "complaints_forward_code", "complaints_last_inbound_at", "complaints_test_sent_at", "complaints_test_received_at"]) {
    assert.match(sql, new RegExp(`ADD COLUMN IF NOT EXISTS ${col} `), col);
    assert.match(schema, new RegExp(`"${col}"`), col);
  }
});

// Graphify, PR #125: a confirmação do Gmail chega quando só se acrescentou o endereço de
// encaminhamento, antes de o filtro existir. Não pode pôr a ligação a verde.
test("a confirmação do Gmail não prova a regra; uma reclamação real ou o teste provam", async () => {
  const { provesForwardingRule } = await import("../server/services/complaint-logic.ts");
  assert.equal(provesForwardingRule("confirmacao_reencaminhamento"), false);
  assert.equal(provesForwardingRule("livro_reclamacoes"), true);
  assert.equal(provesForwardingRule("teste_ligacao"), true);
  // Confirmação reencaminhada por outra via: só o corpo a identifica.
  const bodyOnly = detectComplaintSource({ from: "alguem@gmail.com", subject: "Fwd:", text: "Gmail Forwarding Confirmation - Receive Mail from x@gmail.com" });
  assert.equal(bodyOnly, "confirmacao_reencaminhamento");
  assert.equal(provesForwardingRule(bodyOnly), false);
  const src = read("server/services/complaint-service.ts");
  const store = src.slice(src.indexOf("export async function storeInboundComplaint"), src.indexOf("export async function sendComplaintDeadlineAlerts"));
  // Graphify, revisão do #126: a confirmação também se reconhece pelo TEXTO do email, por isso a decisão
  // tem de usar a fonte calculada depois de ler o corpo, e não só o remetente e o assunto.
  const full = store.indexOf("const source: ComplaintSource = detectComplaintSource({ from: input.from, subject: input.subject, text })");
  assert.ok(full > 0);
  const updates = [...store.matchAll(/complaintsLastInboundAt: now/g)].map((m) => m.index!);
  const testBranch = store.indexOf('if (early === "teste_ligacao")');
  for (const u of updates) {
    const inTestBranch = u > testBranch && u < store.indexOf("return { stored: false, reason: \"teste da ligação\" }");
    assert.ok(inTestBranch || u > full, "a última chegada só se atualiza no teste ou depois de ler o corpo");
  }
  assert.match(store.slice(full), /if \(provesForwardingRule\(source\)\)/);
});

// Graphify, PR #125: se guardar o rascunho falhar, a carta não pode ser impressa com dados por guardar.
test("a carta só é impressa depois de o rascunho ficar guardado", () => {
  const src = read("components/ComplaintDetail.tsx");
  const fn = src.slice(src.indexOf("const printLetter"), src.indexOf("const printProof"));
  assert.match(fn, /const saved = await patch\(/);
  assert.ok(fn.indexOf("if (!saved) return;") > 0 && fn.indexOf("if (!saved) return;") < fn.indexOf("printHtml("));
});
