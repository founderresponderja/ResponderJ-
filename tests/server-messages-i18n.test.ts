// Mensagens de erro do servidor em PT/EN/ES (pagamentos, plataformas e IA primeiro).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { MESSAGES, PATTERNS, requestLang, translateMessage } from "../server/i18n/messages.ts";
import { localizeErrors } from "../server/i18n/localize.ts";

// 1.ª parte: pagamentos, plataformas e IA. 2.ª parte (08/12/2026): todos os ficheiros do servidor.
const FILES = execSync("git ls-files server/routes.ts server/auth.ts server/storage.ts 'server/routes/*.ts' 'server/routes/**/*.ts' server/services/social-logic.ts server/services/social-carousel-logic.ts server/services/social-trends-logic.ts server/services/social-video-logic.ts server/services/review-post-logic.ts server/services/ai-visibility-logic.ts", { cwd: new URL("..", import.meta.url) })
  .toString().trim().split("\n");
// Respostas lidas por máquinas (Stripe, agendamento) e textos internos: não são para pessoas.
const MACHINE = new Set(["Invalid webhook signature", "Webhook signature/secret em falta.", "Webhook processing error", "Sync not configured.", "Unauthorized.", "Pagamento falhado",
  // Webhook de emails recebidos (server/routes/incidents.ts): responde ao Resend, não a pessoas.
  "Assinatura inválida.", "JSON inválido.", "Email incompleto.", "Não foi possível guardar a reclamação.", "Não foi possível reencaminhar.", "Falha ao processar o email.",
  // Registos internos (Saúde técnica) e resultado de ferramenta lido pela IA da Sofia.
  "Rotas «12» não registadas: 12", "Sofia (app): 12", "Não foi possível consultar: 12", "Landing page admin route placeholder."]);

function literals(src: string): string[] {
  const out: string[] = [];
  for (const m of src.matchAll(/\b(?:message|error)\s*:\s*(?:[\w?.]+\s*\?\s*)?"([^"\n]+)"/g)) out.push(m[1]);
  for (const m of src.matchAll(/\?\s*"([^"\n]+)"\s*:\s*"([^"\n]+)"/g)) out.push(m[1], m[2]);
  for (const m of src.matchAll(/\b(?:message|error)\s*:\s*`([^`\n]+)`/g)) out.push(m[1].replace(/\$\{[^}]+\}/g, "12"));
  return out.filter((s) => /\s/.test(s) && !MACHINE.has(s));
}

test("todas as mensagens do servidor têm tradução EN e ES", () => {
  const missing: string[] = [];
  for (const f of FILES) {
    for (const msg of literals(readFileSync(new URL(`../${f}`, import.meta.url), "utf8"))) {
      if (translateMessage(msg, "en") === msg || translateMessage(msg, "es") === msg) missing.push(`${f}: ${msg}`);
    }
  }
  assert.deepEqual(missing, []);
});

test("sem inglês nem «tu» nas mensagens em português destas áreas", () => {
  for (const f of FILES) {
    for (const msg of literals(readFileSync(new URL(`../${f}`, import.meta.url), "utf8"))) {
      assert.doesNotMatch(msg, /\b(Unauthorized|not found|required|Failed|Error|Internal|Invalid|triggered)\b/, `${f}: ${msg}`);
      assert.doesNotMatch(msg, /\bactiv[ao]\b|actualizad|em estado '/, `${f}: «${msg}» (grafia antiga ou estado técnico)`);
      assert.doesNotMatch(msg, /\b(Verifica|Contacta|Aprova|Escolhe|Tenta|Usa|Indica|Cancela-a|podes|tua)(?![\wÀ-ú])/, `${f}: «${msg}» (tratamento por tu)`);
      assert.doesNotMatch(msg, /\b[Rr]eviews?\b/, `${f}: «${msg}» (no site diz-se «avaliação»)`);
    }
  }
});

test("traduções completas e frases com números", () => {
  for (const [pt, [en, es]] of Object.entries(MESSAGES)) {
    assert.ok(en && es && en !== pt && es !== pt, pt);
  }
  assert.equal(translateMessage("No máximo 5 perguntas.", "es"), "Como máximo 5 preguntas.");
  assert.equal(translateMessage("Faltou o texto para Instagram. Tente outra vez.", "en"), "The text for Instagram is missing. Please try again.");
  assert.equal(translateMessage("Mensagem desconhecida.", "en"), "Mensagem desconhecida.");
  assert.equal(translateMessage("Negócio não encontrado.", "pt"), "Negócio não encontrado.");
  assert.ok(PATTERNS.length > 0);
});

test("língua: X-RJ-Lang, depois a do browser, depois português", () => {
  assert.equal(requestLang({ "x-rj-lang": "en", "accept-language": "es-ES" }), "en");
  assert.equal(requestLang({ "accept-language": "es-ES,es;q=0.9,en;q=0.8" }), "es");
  assert.equal(requestLang({ "accept-language": "fr-FR,en;q=0.5" }), "en");
  assert.equal(requestLang({ "x-rj-lang": "de" }), "pt");
  assert.equal(requestLang({}), "pt");
});

test("o middleware traduz só respostas de erro e garante o campo message", () => {
  const run = (status: number, body: any, headers: any) => {
    let sent: any;
    const res: any = { statusCode: status, json: (b: any) => { sent = b; return res; } };
    localizeErrors({ headers }, res, () => undefined);
    res.json(body);
    return sent;
  };
  assert.deepEqual(run(404, { message: "Avaliação não encontrada." }, { "x-rj-lang": "es" }), { message: "Reseña no encontrada." });
  assert.deepEqual(run(400, { error: "Plataforma não suportada." }, { "x-rj-lang": "en" }), { error: "Platform not supported.", message: "Platform not supported." });
  assert.deepEqual(run(502, { error: "google_api_failed", message: "Não foi possível publicar no Google. Tente outra vez." }, { "x-rj-lang": "en" }),
    { error: "google_api_failed", message: "Could not post on Google. Please try again." });
  assert.deepEqual(run(200, { message: "Avaliação não encontrada." }, { "x-rj-lang": "en" }), { message: "Avaliação não encontrada." });
});

test("o site e a app enviam a língua; o servidor liga o middleware antes das rotas", () => {
  const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  assert.match(read("utils/api.ts"), /'X-RJ-Lang': uiLang\(\)/);
  assert.match(read("utils/i18n.tsx"), /setUiLang\(lang\)/);
  assert.match(read("mobile/src/lib/api.ts"), /'X-RJ-Lang': linguaAtual\(\)/);
  const api = read("api/index.ts");
  assert.ok(api.indexOf("app.use(localizeErrors)") > 0 && api.indexOf("app.use(localizeErrors)") < api.indexOf("app.use(originCheck)"));
});

test("pedidos mal formados: 400/413 traduzidos, e no servidor local o middleware vem antes de tudo", () => {
  const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  const api = read("api/index.ts");
  assert.match(api, /entity\.parse\.failed[\s\S]{0,200}status\(err\.type === "entity\.too\.large" \? 413 : 400\)/);
  assert.equal(translateMessage("O pedido é demasiado grande.", "en"), "The request is too large.");
  const local = read("server/index.ts");
  const use = local.indexOf("(app as any).use(localizeErrors)");
  assert.ok(use > 0 && use < local.indexOf("compression()") && use < local.indexOf("use(originCheck"), "localizeErrors antes da origem e do JSON");
});

test("respostas dadas antes da app Express (arranque e chat público) também na língua de quem pede", () => {
  const api = readFileSync(new URL("../api/index.ts", import.meta.url), "utf8");
  const handler = api.slice(api.indexOf("export default async function handler"));
  assert.doesNotMatch(handler, /json\(\{ error: "(Chat error|AI provider not configured)"/);
  assert.match(handler, /said\("Serviço a arrancar\./);
  assert.equal(translateMessage("Serviço a arrancar. Tente de novo dentro de alguns segundos.", "es"), "El servicio se está iniciando. Inténtelo de nuevo en unos segundos.");
  for (const m of ["A Sofia não está disponível neste momento. Tente outra vez daqui a pouco."]) assert.notEqual(translateMessage(m, "en"), m);
  // A verificação de origem responde depois do tradutor, que traduz o campo «error».
  assert.notEqual(translateMessage("Pedido de origem não autorizada", "en"), "Pedido de origem não autorizada");
});
