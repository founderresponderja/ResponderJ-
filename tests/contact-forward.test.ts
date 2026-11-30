// Email de contacto geral (30/11/2026): @responderja.pt → founder.responderja@gmail.com.
import { test } from "node:test";
import assert from "node:assert/strict";
import { contactRecipient, forwardTarget, buildForward, MAX_FORWARD_ATTACHMENTS } from "../server/services/contact-forward-logic.ts";
import { complaintsTokenFromRecipients } from "../server/services/complaint-logic.ts";

test("só o domínio principal é reencaminhado; suporte.responderja.pt segue para erros e reclamações", () => {
  assert.equal(contactRecipient(["Geral <GERAL@responderja.pt>"]), "geral@responderja.pt");
  assert.equal(contactRecipient(["erros@suporte.responderja.pt"]), null);
  assert.equal(contactRecipient(["reclamacoes-abcdefgh12@suporte.responderja.pt"]), null);
  assert.equal(contactRecipient(["alguem@outroresponderja.pt"]), null);
  assert.equal(complaintsTokenFromRecipients(["geral@responderja.pt"]), null);
});

test("destino: founder.responderja@gmail.com, ou CONTACT_FORWARD_TO se for um email válido", () => {
  assert.equal(forwardTarget({}), "founder.responderja@gmail.com");
  assert.equal(forwardTarget({ CONTACT_FORWARD_TO: "outro@exemplo.pt" }), "outro@exemplo.pt");
  assert.equal(forwardTarget({ CONTACT_FORWARD_TO: "lixo" }), "founder.responderja@gmail.com");
});

test("o reencaminhamento responde ao remetente, marca o endereço no assunto e leva os anexos", () => {
  const atts = Array.from({ length: 12 }, (_, i) => ({ filename: `f${i}.pdf`, download_url: `https://r/${i}` }));
  const b = buildForward({ emailId: "e1", recipient: "geral@responderja.pt", from: "cliente@x.pt", subject: "Pedido de informação",
    text: "Olá", html: "<p>Olá</p>", attachments: atts }, "Responder Já <nao-responder@responderja.pt>", "founder.responderja@gmail.com");
  assert.deepEqual(b.to, ["founder.responderja@gmail.com"]);
  assert.deepEqual(b.reply_to, ["cliente@x.pt"]);
  assert.equal(b.subject, "[geral@responderja.pt] Pedido de informação");
  assert.match(b.text, /enviado por cliente@x\.pt/);
  assert.equal((b as any).attachments.length, MAX_FORWARD_ATTACHMENTS);
});
