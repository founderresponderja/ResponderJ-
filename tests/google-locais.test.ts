// Um local do Google por negócio (decisão de 22/12/2026). Antes, uma conta Google com três locais metia as avaliações
// dos três no mesmo negócio.
import { test, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { arrancar } from "./setup/google-api.ts";
import { toGoogleLocations } from "../server/services/google-reviews-logic.ts";

const t = await arrancar();
after(t.fechar);
beforeEach(() => t.limpar());

const uma = (reviewId: string) => ({ reviewId, autor: "Joana Lopes", estrelas: "FIVE", texto: "Comida ótima." });
const tresLocais = () => {
  t.google.porEm("222", uma("cais-1"));
  t.google.porEm("333", uma("belem-1"));
  t.google.porEm("444", uma("alfama-1"));
  for (const [local, locality] of [["222", "Cais do Sodré"], ["333", "Belém"], ["444", "Alfama"]]) t.google.fichas.set(local, { title: "O Pátio", storefrontAddress: { sublocality: locality, locality: "Lisboa" } });
};
/** Autorização no Google e regresso, com a sessão da conta 1. Devolve o estado que a app recebe. */
const ligar = async (negocio: number) => {
  const { oauthUrl } = (await t.pedir("POST", "/api/platforms/connect/google", { establishmentId: negocio })).corpo;
  const volta = await t.pedir("GET", `/api/platforms/callback/google?state=${new URL(oauthUrl).searchParams.get("state")}&code=x`);
  return (await t.pedir("POST", "/api/platforms/finish", { ticket: new URL(volta.destino!).searchParams.get("ticket") })).corpo.status;
};
const estado = async (negocio: number) => (await t.pedir("GET", `/api/platforms/status?establishmentId=${negocio}`)).corpo.google;
const escolher = (negocio: number, id: string, conta = 1) => t.pedir("POST", "/api/platforms/google/select-location", { establishmentId: negocio, locationId: id }, conta);
const sincronizar = (negocio: number) => t.pedir("GET", `/api/platforms/sync/google?establishmentId=${negocio}`);
const importadas = async (negocio: number) => (await t.sql("SELECT external_id FROM reviews WHERE establishment_id = $1 ORDER BY 1", [negocio])).map((r) => r.external_id);
const desligar = (negocio: number) => t.pedir("POST", "/api/platforms/disconnect/google", { establishmentId: negocio });

test("conta Google com um só local: liga logo, sem perguntar", async () => {
  t.google.porEm("222", uma("cais-1"));
  assert.equal(await ligar(11), "connected");
  const google = await estado(11);
  assert.deepEqual([google.connected, google.pageName, google.pages], [true, "O Pátio", undefined]);
  assert.equal((await sincronizar(11)).corpo.imported, 1);
});

test("conta Google com vários locais: pergunta qual é o deste negócio e só importa esse", async () => {
  tresLocais();
  assert.equal(await ligar(11), "choose_location");
  const antes = await estado(11);
  assert.deepEqual([antes.connected, antes.status], [false, "pending_location"]);
  assert.deepEqual(antes.pages.map((p: any) => p.name), ["O Pátio · Cais do Sodré", "O Pátio · Belém", "O Pátio · Alfama"]);
  const semLocal = await sincronizar(11);
  assert.deepEqual([semLocal.status, semLocal.corpo.code], [409, "choose_location"], "diz o que falta, em vez de «Google não ligado»");

  const belem = antes.pages.find((p: any) => p.name.endsWith("Belém"));
  assert.deepEqual((await escolher(11, belem.id)).corpo, { connected: true, pageName: "O Pátio · Belém" });
  const depois = await estado(11);
  assert.deepEqual([depois.connected, depois.pageName, depois.pages], [true, "O Pátio · Belém", undefined]);
  assert.equal((await sincronizar(11)).corpo.imported, 1);
  assert.deepEqual(await importadas(11), ["belem-1"]);
});

test("um local já usado noutro negócio aparece com o nome desse negócio e não se pode escolher", async () => {
  tresLocais();
  await desligar(10);
  await ligar(10);
  const [cais, belem] = (await estado(10)).pages;
  await escolher(10, cais.id);
  assert.equal(await ligar(11), "choose_location");
  const paginas = (await estado(11)).pages;
  assert.deepEqual(paginas.map((p: any) => p.usedBy ?? null), ["O Pátio", null, null]);
  const recusa = await escolher(11, cais.id);
  assert.equal(recusa.status, 409);
  assert.match(recusa.corpo.error, /já está ligado a O Pátio/);
  assert.equal((await escolher(11, belem.id)).status, 200);
});

test("dois negócios a escolher o mesmo local ao mesmo tempo: só um fica com ele", async () => {
  tresLocais();
  await desligar(10);
  await ligar(10); await ligar(11);
  const [cais] = (await estado(10)).pages;
  const estados = (await Promise.all([escolher(10, cais.id), escolher(11, cais.id)])).map((r) => r.status).sort();
  assert.deepEqual(estados, [200, 409]);
});

test("o único local da conta já é de outro negócio: diz isso e não liga nada", async () => {
  t.google.porEm("222", uma("cais-1"));
  await sincronizar(10); // a ligação antiga do negócio 10 fica com o único local
  assert.equal(await ligar(11), "location_in_use");
  assert.equal((await estado(11)).connected, false);
  assert.equal((await t.sql("SELECT count(*)::int AS n FROM social_platform_connections WHERE establishment_id = 11"))[0].n, 0);
});

test("conta Google sem nenhum local: diz isso e não liga nada", async () => {
  t.google.locais = [];
  assert.equal(await ligar(11), "no_locations");
  assert.equal((await t.sql("SELECT count(*)::int AS n FROM social_platform_connections WHERE establishment_id = 11"))[0].n, 0);
});

test("renovar a autorização não volta a perguntar; desligar e voltar a ligar pergunta", async () => {
  tresLocais();
  await ligar(11);
  await escolher(11, (await estado(11)).pages[1].id);
  await t.sql("UPDATE social_platform_connections SET status = 'expired' WHERE establishment_id = 11");
  assert.equal(await ligar(11), "connected");
  assert.equal((await estado(11)).pageName, "O Pátio · Belém");
  await desligar(11);
  assert.equal(await ligar(11), "choose_location");
});

test("ligações feitas antes desta mudança: com um local, ficam com ele; com vários, param e pedem para escolher", async () => {
  t.google.porEm("222", uma("cais-1"));
  assert.equal((await sincronizar(10)).corpo.imported, 1);
  assert.equal((await estado(10)).pageName, "O Pátio");

  await t.limpar();
  tresLocais();
  const r = await sincronizar(10);
  assert.equal(r.status, 409);
  assert.equal(r.corpo.code, "choose_location");
  assert.deepEqual(await importadas(10), [], "não mistura os três locais");
  const google = await estado(10);
  assert.deepEqual([google.connected, google.status, google.pages.length], [false, "pending_location", 3]);
});

test("desligar a meio de uma sincronização: a ligação continua desligada", async () => {
  for (const preparar of [() => t.google.porEm("222", uma("cais-1")), tresLocais]) {
    await t.limpar();
    preparar();
    const responder = t.google.responder.bind(t.google);
    // Enquanto o Google responde, a pessoa desliga.
    t.google.responder = (async (url: URL, ...resto: [string, any]) => { if (url.pathname.endsWith("/locations")) await desligar(10); return responder(url, ...resto); }) as any;
    try { await sincronizar(10); } finally { t.google.responder = responder; }
    const [{ status, access_token, refresh_token }] = await t.sql("SELECT status, access_token, refresh_token FROM social_platform_connections WHERE id = 1");
    assert.deepEqual([status, access_token, refresh_token], ["disconnected", null, null]);
  }
});

test("desligar enquanto a chave se renova: a chave nova não fica guardada", async () => {
  t.google.porEm("222", uma("cais-1"));
  await t.sql("UPDATE social_platform_connections SET token_expires_at = now() - interval '1 minute' WHERE id = 1");
  const responder = t.google.responder.bind(t.google);
  t.google.responder = (async (url: URL, ...resto: [string, any]) => { if (url.hostname === "oauth2.googleapis.com") await desligar(10); return responder(url, ...resto); }) as any;
  try { await sincronizar(10); } finally { t.google.responder = responder; }
  const [{ status, access_token }] = await t.sql("SELECT status, access_token FROM social_platform_connections WHERE id = 1");
  assert.deepEqual([status, access_token], ["disconnected", null]);
});

test("limite de plataformas: uma ligação à espera de local também conta", async () => {
  tresLocais();
  await t.sql("UPDATE users SET subscription_plan = 'trial', selected_plan = 'trial' WHERE id = 1");
  try {
    assert.equal(await ligar(11), "choose_location");
    assert.equal((await t.pedir("POST", "/api/platforms/connect/facebook", { establishmentId: 11 })).status, 402);
  } finally { await t.sql("UPDATE users SET subscription_plan = 'pro', selected_plan = NULL WHERE id = 1"); }
});

test("um local que falha não impede os outros de sincronizar", async () => {
  tresLocais();
  await desligar(10);
  await ligar(10); await ligar(11);
  const [cais, belem] = (await estado(10)).pages;
  await escolher(10, cais.id); await escolher(11, belem.id);
  t.google.locaisAvariados.add("222");
  const { reviewSyncService } = await import("../server/services/review-sync-service.ts");
  await reviewSyncService.syncAllConnectedPlatforms();
  assert.deepEqual([await importadas(10), await importadas(11)], [[], ["belem-1"]]);
  const falhou = (await t.sql("SELECT meta FROM social_platform_connections WHERE establishment_id = 10 AND platform = 'google'"))[0].meta;
  assert.equal(falhou.lastSync.ok, false);
  assert.equal(falhou.location.label, "O Pátio · Cais do Sodré", "e continua com o local dele");
});

test("mudar de local a meio de uma passagem por todas as ligações: importa o novo, não o antigo", async () => {
  tresLocais();
  await desligar(10);
  await ligar(10); await ligar(11);
  const [cais, belem, alfama] = (await estado(10)).pages;
  await escolher(10, cais.id); await escolher(11, belem.id);
  await t.sql("UPDATE social_platform_connections SET last_sync_at = CASE establishment_id WHEN 10 THEN now() - interval '2 days' ELSE now() - interval '1 day' END");
  const { reviewSyncService } = await import("../server/services/review-sync-service.ts");
  const responder = t.google.responder.bind(t.google);
  let mudou = false;
  // Enquanto o Google responde sobre o negócio 10, a pessoa troca o local do 11.
  t.google.responder = (async (url: URL, ...resto: [string, any]) => {
    if (!mudou && url.pathname.endsWith("/222/reviews")) { mudou = true; await desligar(11); await ligar(11); await escolher(11, alfama.id); }
    return responder(url, ...resto);
  }) as any;
  try { await reviewSyncService.syncAllConnectedPlatforms(); } finally { t.google.responder = responder; }
  assert.deepEqual([await importadas(10), await importadas(11)], [["cais-1"], ["alfama-1"]]);
});

test("um grupo de locais sem acesso não esconde os outros", async () => {
  tresLocais();
  t.google.contas = ["999", "111"];
  assert.equal(await ligar(11), "choose_location");
  assert.equal((await estado(11)).pages.length, 3);
});

test("um grupo de locais que não respondeu: com um só à vista, pergunta na mesma", async () => {
  t.google.porEm("222", uma("cais-1"));
  t.google.contas = ["999", "111"];
  assert.equal(await ligar(11), "choose_location");
  const { pages } = await estado(11);
  assert.deepEqual(pages.map((p: any) => p.name), ["O Pátio"]);
  assert.equal((await escolher(11, pages[0].id)).status, 200);
  assert.equal((await sincronizar(10)).corpo.code, "choose_location", "e as ligações antigas também");
});

test("Sofia: à espera de local não é «expirou», e uma plataforma desligada de propósito não dá aviso", async () => {
  const { nudgeFacts } = await import("../server/sofia/tools.ts");
  const { computeNudges } = await import("../server/sofia/sofia-logic.ts");
  const avisos = async () => computeNudges("customer", await nudgeFacts({ audience: "customer", user: { id: 1, subscriptionPlan: "pro", credits: 100 } } as any)).map((n) => `${n.id}: ${n.text}`);
  const mudar = (estado: string) => t.sql("UPDATE social_platform_connections SET status = $1 WHERE platform = 'google'", [estado]);
  assert.deepEqual(await avisos(), []);
  await mudar("expired");
  assert.match((await avisos()).join(), /^conn-google: A ligação ao Google expirou/);
  await mudar("pending_location");
  assert.match((await avisos()).join(), /^choose-google: Falta escolher o local do Google/);
  await mudar("disconnected");
  assert.deepEqual(await avisos(), []);
});

test("só o dono do negócio escolhe, e só entre os locais da conta dele", async () => {
  tresLocais();
  await ligar(11);
  const [cais] = (await estado(11)).pages;
  assert.equal((await escolher(11, cais.id, 2)).status, 403);
  assert.equal((await escolher(11, "accounts/111/locations/987")).status, 404);
  assert.equal((await escolher(11, "")).status, 400);
  assert.equal((await escolher(10, cais.id)).status, 404, "o negócio 10 não está à espera de local");
  assert.equal((await estado(11)).connected, false);
});

test("nome à vista: junta a zona e, se dois ficarem iguais, a morada", () => {
  const local = (id: string, title: string, storefrontAddress?: object) => ({ account: "accounts/1", name: `locations/${id}`, title, storefrontAddress });
  assert.deepEqual(toGoogleLocations([
    local("1", "O Pátio", { sublocality: "Belém", locality: "Lisboa" }),
    local("2", "O Pátio", { locality: "Porto", addressLines: ["Rua A, 1"] }),
    local("3", "O Pátio", { locality: "Porto", addressLines: ["Rua B, 2", "Loja 3"] }),
    local("4", "Ao domicílio"),
    { ...local("1", "O Pátio", { sublocality: "Belém" }), account: "accounts/2" }, // o mesmo local, visto por outro grupo
  ]), [
    { name: "accounts/1/locations/1", label: "O Pátio · Belém" },
    { name: "accounts/1/locations/2", label: "O Pátio · Porto, Rua A, 1" },
    { name: "accounts/1/locations/3", label: "O Pátio · Porto, Rua B, 2" },
    { name: "accounts/1/locations/4", label: "Ao domicílio" },
  ]);
});
