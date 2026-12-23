// Plataformas na app (maqueta 4, aprovada a 23/12/2026): ligar, sincronizar, desligar e escolher o local sem ir ao site.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { definirLingua } from "../mobile/src/lib/i18n-core.ts";
import { novaEpoca } from "../mobile/src/lib/epoca-conta.ts";
import { PLATAFORMAS_A_MAO, SEM_LIGACAO } from "../mobile/src/lib/passos.ts";
import { avaliacoesNovas, doNegocio, erroAoLigar, estadoDaLigacao, pedir, porEscolher, tirarPedido } from "../mobile/src/lib/plataformas.ts";
import { MANUAL_PLATFORMS } from "../shared/publish-modes.ts";
import { appKnowledge } from "../server/sofia/knowledge.ts";

const ler = (f: string) => readFileSync(new URL(`../mobile/src/${f}`, import.meta.url), "utf8");
const ecra = ler("app/(app)/platforms.tsx"), escolha = ler("app/escolher-local.tsx");

test("as nove plataformas do site estão na app, e todas as «Escrever» são aceites pelo servidor", () => {
  const site = [...readFileSync(new URL("../components/PlatformList.tsx", import.meta.url), "utf8").matchAll(/^\s+key: '([a-z_]+)',/gm)].map((m) => m[1]);
  assert.deepEqual(["google", "facebook", ...SEM_LIGACAO].sort(), site.sort());
  for (const p of PLATAFORMAS_A_MAO) assert.ok((MANUAL_PLATFORMS as readonly string[]).includes(p), p);
});

test("estado de cada ligação e o que falta fazer", () => {
  definirLingua("pt");
  const de = (status: string, connected = false) => estadoDaLigacao({ status, connected });
  assert.deepEqual([de("connected", true), de("expired"), de("disconnected"), de("pending_location"), de("pending_page")].map((e) => [e.texto, e.cor]), [
    ["Ligada", "sucesso"], ["Ligação expirada", "perigo"], ["Não ligada", "textoSecundario"], ["Falta escolher o local", "aviso"], ["Falta escolher a página", "aviso"],
  ]);
  assert.deepEqual([porEscolher({ connected: false, status: "pending_location" }), porEscolher(undefined)], [true, false]);
  assert.equal(estadoDaLigacao(undefined).texto, "A verificar…");
});

test("vários locais não é erro: abre a escolha; os outros finais dizem o que se passou", () => {
  for (const s of ["connected", "choose_location", "choose_page"]) assert.equal(erroAoLigar(s), null, s);
  for (const s of ["no_locations", "location_in_use", "no_pages", "token_exchange_failed"]) assert.ok(erroAoLigar(s), s);
  assert.match(ecra, /status === 'choose_location' \|\| status === 'choose_page'\) abrirEscolha\(/);
  assert.doesNotMatch(ecra + escolha, /use o site|em responderja\.pt/);
  assert.deepEqual([0, 1, 4].map(avaliacoesNovas), ["Sem avaliações novas.", "1 avaliação nova na Caixa de entrada.", "4 avaliações novas na Caixa de entrada."]);
});

test("recados para um negócio: só ele os lê, uma vez, e nunca depois de a conta mudar", () => {
  pedir({ acao: "importar", negocio: 7 });
  pedir({ acao: "erro", negocio: 8, texto: "x" });
  assert.equal(tirarPedido(9), null);
  assert.deepEqual(tirarPedido(8), { acao: "erro", negocio: 8, texto: "x" });
  assert.deepEqual([tirarPedido(7), tirarPedido(7)], [{ acao: "importar", negocio: 7 }, null]);
  pedir({ acao: "ligar", negocio: 7 });
  novaEpoca();
  assert.equal(tirarPedido(7), null);
});

test("numa agência, tudo vai com o negócio escolhido; desligar pede confirmação", () => {
  assert.deepEqual([doNegocio(7), doNegocio(null)], ["?establishmentId=7", ""]);
  for (const pedido of ["/platforms/connect/", "/platforms/disconnect/"]) assert.match(ecra.slice(ecra.indexOf(pedido)), /^[^\n]*establishmentId: negocio/, pedido);
  assert.match(ecra, /<Ligacoes key=\{`\$\{epocaAtual\(\)\}:\$\{negocio\}`\}/, "o estado de um negócio não passa para outro");
  assert.match(ecra, /display: vista === 'redes' \? 'none' : 'flex'/, "abrir «Redes sociais» não perde o que está a meio");
  assert.match(ecra, /style: 'destructive', onPress: \(\) => desligar\(/);
  assert.match(escolha, /establishmentId: negocio/);
});

test("a Sofia já não manda ao site para escolher o local ou desligar", () => {
  const s = appKnowledge("app-android").split("Só existem no site")[1];
  assert.doesNotMatch(s, /local do Google|desligar/);
});
