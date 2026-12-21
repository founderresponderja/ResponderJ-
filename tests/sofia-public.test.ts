// Sofia da página inicial (POST /api/ai/chat, sem sessão): limites e preços.
// Antes da correção, api/index.ts enviava qualquer mensagem à IA, sem limite de tamanho nem de
// pedidos, e as instruções não tinham planos nem preços.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  preparePublicChat, createPublicChatLimiter, publicSystemInstruction, clientIp, toPlainText, PUBLIC_CHAT_LIMITS,
} from "../server/services/sofia-public.ts";
import { PLANS, PLAN_KEYS } from "../shared/plans.ts";
import { readFileSync } from "node:fs";
import { execSync } from "node:child_process";

test("mensagem acima do limite é recusada antes de chegar à IA (413)", () => {
  const r = preparePublicChat({ message: "a".repeat(PUBLIC_CHAT_LIMITS.maxMessageChars + 1), language: "pt" });
  assert.equal(r.ok, false);
  assert.equal((r as any).status, 413);
  assert.match((r as any).error, /demasiado longa/);
});

test("corpo do pedido demasiado grande é recusado (413)", () => {
  const r = preparePublicChat({ tooLarge: true, language: "en" });
  assert.equal(r.ok, false);
  assert.equal((r as any).status, 413);
});

test("mensagem vazia é recusada (400)", () => {
  const r = preparePublicChat({ message: "   " });
  assert.equal(r.ok, false);
  assert.equal((r as any).status, 400);
});

test("histórico limitado às últimas mensagens e cortado em tamanho", () => {
  const history = Array.from({ length: 20 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: `m${i}-` + "x".repeat(5000) }));
  const r = preparePublicChat({ message: "Olá", history });
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.ok(!r.prompt.includes("m15-"), "mensagens antigas não seguem");
  assert.ok(r.prompt.includes("m19-"));
  const max = PUBLIC_CHAT_LIMITS.maxHistoryItems * (PUBLIC_CHAT_LIMITS.maxHistoryItemChars + 20) + 100;
  assert.ok(r.prompt.length < max, `prompt com ${r.prompt.length} caracteres`);
});

test("instruções têm todos os planos com o preço de shared/plans.ts", () => {
  for (const lang of ["pt", "en", "es"] as const) {
    const text = publicSystemInstruction(lang);
    for (const k of PLAN_KEYS) {
      const p = PLANS[k];
      assert.ok(text.includes(p.label), `${lang}: falta ${p.label}`);
      if (p.priceEur > 0) assert.ok(text.includes(p.priceEur.toFixed(2).replace(".", ",")), `${lang}: falta o preço de ${p.label}`);
    }
  }
  const r = preparePublicChat({ message: "Quanto custa?", language: "pt" });
  assert.ok(r.ok && r.systemInstruction.includes(PLANS.starter.priceEur.toFixed(2).replace(".", ",")));
});

test("limite por IP: 6 por minuto; volta a deixar depois de um minuto", () => {
  const allow = createPublicChatLimiter();
  const t0 = 1_000_000;
  for (let i = 0; i < PUBLIC_CHAT_LIMITS.perIpPerMinute; i++) assert.equal(allow("1.1.1.1", t0 + i), true);
  assert.equal(allow("1.1.1.1", t0 + 10), false);
  assert.equal(allow("2.2.2.2", t0 + 10), true, "outro visitante não é afetado");
  assert.equal(allow("1.1.1.1", t0 + 61_000), true);
});

test("limite por IP por hora", () => {
  const allow = createPublicChatLimiter({ ...PUBLIC_CHAT_LIMITS, perIpPerMinute: 1000, perIpPerHour: 3 });
  assert.equal(allow("9.9.9.9", 0), true);
  assert.equal(allow("9.9.9.9", 1), true);
  assert.equal(allow("9.9.9.9", 2), true);
  assert.equal(allow("9.9.9.9", 30 * 60_000), false);
  assert.equal(allow("9.9.9.9", 61 * 60_000), true);
});

test("teto da instância trava muitos IP diferentes", () => {
  const allow = createPublicChatLimiter({ ...PUBLIC_CHAT_LIMITS, perInstancePerMinute: 5 });
  for (let i = 0; i < 5; i++) assert.equal(allow(`10.0.0.${i}`, 100), true);
  assert.equal(allow("10.0.0.99", 100), false);
});

test("IP do visitante vem do primeiro endereço de x-forwarded-for", () => {
  assert.equal(clientIp({ "x-forwarded-for": "203.0.113.5, 10.0.0.1" }), "203.0.113.5");
  assert.equal(clientIp({ "x-real-ip": "198.51.100.7" }), "198.51.100.7");
  assert.equal(clientIp({}, "127.0.0.1"), "127.0.0.1");
});

// Resposta errada vista a 30/11 («Aceda ao website… clique em **Registo**… escolha o plano»).
test("instruções têm os passos reais do registo, com os nomes dos botões do site", () => {
  const pt = publicSystemInstruction("pt");
  for (const t of ["Começar grátis", "Continuar com Google", "Entrar na Conta", "Plataformas", "Planos & Faturação", "sem cartão", "não lhe digas para ir ao site"]) {
    assert.ok(pt.includes(t), `pt: falta «${t}»`);
  }
  assert.ok(/Não se escolhe plano no registo/.test(pt));
  assert.ok(publicSystemInstruction("en").includes("Start for free"));
  assert.ok(publicSystemInstruction("es").includes("Empezar gratis"));
  for (const lang of ["pt", "en", "es"] as const) assert.match(publicSystemInstruction(lang), /markdown/);
  // RJ-13.7: o nome tem de ser o do botão do site (utils/translations.ts → startFree).
  const tr = readFileSync(new URL("../utils/translations.ts", import.meta.url), "utf8");
  for (const b of ["Começar grátis", "Start for free", "Empezar gratis"]) assert.ok(tr.includes(`startFree: "${b}"`), b);
});

test("respostas sem marcação markdown (o chat mostra texto simples)", () => {
  assert.equal(toPlainText("2. Clique no botão de **Registo** ou **Criar Conta**."), "2. Clique no botão de Registo ou Criar Conta.");
  assert.equal(toPlainText("## Planos\n* Experimental\n* Starter"), "Planos\n- Experimental\n- Starter");
  assert.equal(toPlainText("o plano *Profissional* custa"), "o plano Profissional custa");
  assert.equal(toPlainText("1. Abra `Plataformas`"), "1. Abra Plataformas");
  assert.equal(toPlainText("10 * 2 = 20"), "10 * 2 = 20", "asterisco isolado fica");
});

// 08/12/2026 (handoff #3): as instruções tratavam o visitante por «tu» («carrega», «escreve», «pulsa»),
// não davam o email da equipa e a rota Express (server/routes/ai-chat.ts) tinha outras instruções,
// com «Gemini 2.5», «CRM» e suporte@responderja.com (endereço que não é nosso).
test("Sofia pública: trata por você (PT) e usted (ES) e dá o email da equipa", () => {
  const pt = publicSystemInstruction("pt");
  assert.match(pt, /«você»/);
  assert.doesNotMatch(pt, /\b(carrega em «Testar|escreve o email|Aceita os Termos|usa o menu|liga o Google)\b/);
  const es = publicSystemInstruction("es");
  assert.match(es, /«usted»/);
  assert.doesNotMatch(es, /\b(pulsa|escribe el email|Acepta los|usa el menú|conecta Google)\b/);
  for (const lang of ["pt", "en", "es"] as const) assert.ok(publicSystemInstruction(lang).includes("geral@responderja.pt"), lang);
});

test("rota Express da Sofia usa as instruções da Sofia pública, sem textos antigos", () => {
  const src = readFileSync(new URL("../server/routes/ai-chat.ts", import.meta.url), "utf8");
  assert.match(src, /preparePublicChat\(req\.body\)/);
  assert.doesNotMatch(src, /És a Sofia|Gemini 2\.5|CRM|Sê concisa/);
});

test("nenhum texto do servidor ou do site indica o email errado suporte@responderja.com", () => {
  const files = execSync("git ls-files server components api shared utils", { cwd: new URL("..", import.meta.url) }).toString().trim().split("\n");
  const hits = files.filter((f) => /\.(ts|tsx)$/.test(f) && readFileSync(new URL(`../${f}`, import.meta.url), "utf8").includes("suporte@responderja.com"));
  assert.deepEqual(hits, []);
});

test("mensagem de erro da Sofia num só sítio e com tradução", async () => {
  const { SOFIA_DOWN } = await import("../server/services/sofia-public.ts");
  const { translateMessage } = await import("../server/i18n/messages.ts");
  assert.notEqual(translateMessage(SOFIA_DOWN, "en"), SOFIA_DOWN);
  for (const f of ["api/index.ts", "server/routes/ai-chat.ts"]) {
    assert.doesNotMatch(readFileSync(new URL(`../${f}`, import.meta.url), "utf8"), /const SOFIA_DOWN =/, f);
  }
});
