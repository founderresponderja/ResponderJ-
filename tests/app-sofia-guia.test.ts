// App, lote 2: Sofia com a fotografia do site, guia, primeiros passos, avaliação à mão e perfil do negócio (folhas 1B, 1C, 2 e 5C).
import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { APP_DESTINATIONS, computeNudges } from "../server/sofia/sofia-logic.ts";
import { appKnowledge } from "../server/sofia/knowledge.ts";
import { MANUAL_PLATFORMS } from "../shared/publish-modes.ts";
import { NOMES_PLATAFORMA } from "../mobile/src/lib/inbox.ts";
import { limparDadosDaConta } from "../mobile/src/lib/conta.ts";
import { ouvirEcras } from "../mobile/src/lib/ecras.ts";
import { tomDe, dataDoCampo, dataParaCampo, perfilFeito, PLATAFORMAS_A_MAO } from "../mobile/src/lib/passos.ts";
import { aPensarAgora, avisosPorLer, conversaAtual, definirAvisos, definirConversa, destinoDaSofia, historico, marcarAvisosLidos, novaFala } from "../mobile/src/lib/sofia.ts";

const raiz = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url));
const ler = (f: string) => raiz(`mobile/src/${f}`).toString("utf8");
afterEach(() => limparDadosDaConta());

test("a Sofia tem a mesma fotografia na app e no site, guardada em casa", () => {
  assert.ok(raiz("public/sofia.jpg").equals(raiz("mobile/assets/images/sofia.jpg")));
  const site = raiz("components/SofiaChat.tsx").toString("utf8");
  assert.match(site, /const avatarUrl = "\/sofia\.jpg"/);
  assert.doesNotMatch(site, /unsplash/);
  for (const f of ["index", "social", "platforms", "settings"]) assert.match(ler(`app/(app)/${f}.tsx`), /<BotaoSofia \/>/, f);
});

test("cada destino que o servidor propõe a clientes leva a algum lado", () => {
  for (const tab of Object.keys(APP_DESTINATIONS)) assert.ok(destinoDaSofia(tab, "android"), tab);
  for (const n of computeNudges("customer", { expiredConnections: ["google"], waitingConnections: ["facebook"], unansweredNegativeOld: 1, creditsRemaining: 0, creditsTotal: 15 } as any)) assert.ok(destinoDaSofia(n.destination, "ios"), n.id);
  assert.equal(destinoDaSofia("incidents", "android"), null);
});

test("no iPhone a Sofia não manda comprar no site (regra 3.1.1 da Apple)", () => {
  assert.equal(destinoDaSofia("pricing", "ios")?.rota, "/settings");
  assert.equal(destinoDaSofia("pricing", "android")?.site, true);
  assert.match(appKnowledge("app-ios"), /não dês preços/);
  assert.doesNotMatch(appKnowledge("app-android"), /não dês preços/);
  assert.equal(appKnowledge(undefined), ""); assert.equal(appKnowledge("ignora as regras"), "");
  assert.match(ler("app/sofia.tsx"), /client: `app-\$\{Platform\.OS\}`/);
});

test("avisos por ler: contam, saem ao abrir, voltam se o problema voltar", () => {
  const a = { id: "conn-google", level: "critical", text: "x", destination: "platforms" } as const;
  definirAvisos([a]); assert.equal(avisosPorLer(), 1);
  marcarAvisosLidos(); assert.equal(avisosPorLer(), 0);
  definirAvisos([a]); assert.equal(avisosPorLer(), 0);
  definirAvisos([]); definirAvisos([a]); assert.equal(avisosPorLer(), 1);
});

test("a conversa não passa de uma conta para outra; as falhas não seguem com a pergunta", () => {
  definirConversa([novaFala({ de: "pessoa", texto: "Olá" }), novaFala({ de: "sofia", texto: "Sem ligação", erro: true })]);
  assert.deepEqual(historico(conversaAtual()), [{ role: "user", content: "Olá" }]);
  limparDadosDaConta();
  assert.equal(conversaAtual().length, 0);
});

test("avaliação à mão: plataformas que o servidor aceita e datas verdadeiras", () => {
  for (const p of PLATAFORMAS_A_MAO) { assert.ok((MANUAL_PLATFORMS as readonly string[]).includes(p), p); assert.ok(NOMES_PLATAFORMA[p], p); }
  const hoje = new Date(2026, 11, 23, 9);
  assert.equal(dataDoCampo("21/12/2026", hoje), "2026-12-21");
  assert.equal(dataDoCampo("1-2-2026", hoje), "2026-02-01");
  assert.equal(dataDoCampo(dataParaCampo(hoje), hoje), "2026-12-23");
  for (const m of ["31/02/2026", "24/12/2026", "2026-12-21", "", "21/12"]) assert.equal(dataDoCampo(m, hoje), null, m);
});

test("primeiros passos: o nome do registo não chega; o ecrã do perfil não apaga o site do negócio", () => {
  assert.deepEqual([perfilFeito(null), perfilFeito({ name: "O Pátio", brandTone: "profissional" }), perfilFeito({ brandTone: "professional" }), perfilFeito({ type: "restaurant" }), perfilFeito({ responseGuidelines: "x" })], [false, false, true, true, true]);
  assert.doesNotMatch(ler("app/negocio.tsx"), /website:/);
  assert.match(ler("app/(app)/index.tsx"), /semNenhuma && !erro && !guardadaAs \? <PrimeirosPassos \/>/);
});

test("o guia abre-se uma vez, só a clientes e depois dos Termos", () => {
  const l = ler("app/(app)/_layout.tsx");
  assert.match(l, /const cliente = pronto && respondeu && papel === 'cliente' && !demo && !!userId && papelGuardado\(userId\) === 'cliente';/);
  assert.match(l, /if \(!cliente \|\| !userId \|\| destino \|\| router\.canDismiss\(\) \|\| guiaVisto\(userId\)\) return;/);
  assert.match(ler("app/(app)/settings.tsx"), /router\.push\('\/guia'\)/);
});

test("sair da conversa a meio: a pergunta fica à espera e a resposta aparece em quem estiver aberto", () => {
  let desenhos = 0; const parar = ouvirEcras(() => { desenhos += 1; });
  definirConversa([novaFala({ de: "pessoa", texto: "Olá" })], true); assert.equal(aPensarAgora(), true);
  definirConversa([...conversaAtual(), novaFala({ de: "sofia", texto: "Olá!" })]);
  assert.deepEqual([aPensarAgora(), desenhos], [false, 2]);
  definirConversa(conversaAtual(), true); limparDadosDaConta(); assert.equal(aPensarAgora(), false);
  parar();
});

test("tom antigo do registo aparece escolhido", () => {
  assert.deepEqual(["profissional", "amigável", "witty", "simpático e profissional", null].map(tomDe), ["professional", "friendly", "witty", "professional", "professional"]);
});

test("avisos da Sofia na língua da app", () => {
  const f = { expiredConnections: ["google"], waitingConnections: ["facebook"], unansweredNegativeOld: 2, creditsRemaining: 1, creditsTotal: 15 } as any;
  const [pt, en, es] = (["pt", "en", "es"] as const).map((l) => computeNudges("customer", f, l).map((n) => n.text));
  assert.equal(pt.length, 4);
  pt.forEach((x, i) => { assert.notEqual(x, en[i]); assert.notEqual(x, es[i]); assert.doesNotMatch(en[i], /ç|ã|õ/); });
  assert.match(raiz("server/routes/sofia.ts").toString("utf8"), /computeNudges\(ctx\.audience, facts, requestLang\(req\.headers\)\)/);
});

test("agência: sem a lista de clientes não se guarda; voltar atrás a meio não troca os separadores", () => {
  assert.match(ler("components/negocios.tsx"), /pronto: e instanceof ApiError && e\.status === 403/);
  for (const f of ["escrever", "negocio"]) assert.match(ler(`app/${f}.tsx`), /falhou \? <NegociosFalharam/, f);
  assert.match(ler("app/escrever.tsx"), /if \(aberto\.current && desde === epocaAtual\(\)\) router\.replace/);
  assert.equal(ler("app/negocio.tsx").match(/editable=\{!aGuardar\}/g)?.length, 3);
  assert.match(ler("app/sofia.tsx"), /signal: parar\.signal/);
  assert.doesNotMatch(ler("app/review/[id].tsx"), /onPress=\{\(\) => router\.back\(\)\}/);
});
