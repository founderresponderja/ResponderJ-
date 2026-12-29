// 29/12/2026: a Sofia avisa quem usa uma versão sem uma correção de segurança que já saiu, em todos os planos, e ajuda a
// ligar os dois passos nos planos pagos.
import { test, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { arrancarApp } from "./setup/app-inteira.ts";
import { SECURITY_UPDATES as LISTA, needsSecurityUpdate, parseAppClient, type SecurityUpdate } from "../shared/security-updates.ts";
import { APP_DESTINATIONS } from "../server/sofia/sofia-logic.ts";
import { destinoDaSofia, rotuloDestino } from "../mobile/src/lib/sofia.ts";

const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const app = await arrancarApp();
after(app.fechar);
const PLANOS = ["trial", "starter", "pro", "agency"] as const;
for (const [i, plano] of PLANOS.entries()) await app.conta(i + 1, plano);
await app.conta(5, "trial");
await app.agencia(1, 4, [5]);
await app.conta(6, "trial", { is_admin: true });
// A lista que o servidor lê (os testes carregam outra cópia do ficheiro).
const { SECURITY_UPDATES } = await import(new URL("../shared/security-updates.ts", import.meta.url).href);
const publicadas: SecurityUpdate[] = LISTA.slice();
const sair = (...u: SecurityUpdate[]) => { SECURITY_UPDATES.length = 0; SECURITY_UPDATES.push(...u); if (LISTA !== SECURITY_UPDATES) { LISTA.length = 0; LISTA.push(...u); } };
beforeEach(() => { sair(); app.ia.pedidos.length = 0; app.ia.responder = null; });

const avisos = async (conta: number, versao?: string, lingua = "pt") =>
  (await app.pedir(conta, "GET", "/api/sofia/nudges", undefined, { "X-RJ-Lang": lingua, ...(versao ? { "X-RJ-App": versao } : {}) })).corpo.nudges
    .filter((n: any) => n.id.startsWith("security-update"));

test("versões: compara números, não letras, e não avisa quando não sabe", () => {
  sair({ product: "android", version: "1.10.0" }, { product: "site", version: "2027-01-05T10:00:00Z" });
  const falta = (c: string) => needsSecurityUpdate(parseAppClient(c));
  assert.deepEqual(["android/1.9.9", "android/1.10", "android/1.10.0", "android/2.0", "ios/1.0.0"].map(falta), [true, false, false, false, false]);
  assert.deepEqual(["site/2027-01-05T09:59:59.000Z", "site/2027-01-05T10:00:01.000Z"].map(falta), [true, false]);
  for (const mau of [undefined, "", "android/", "android/x", "windows/1.0", "site/ontem", `android/${"1".repeat(500)}`, "android/1.0.0\n"]) assert.equal(falta(mau as any), false, String(mau).slice(0, 20));
});

test("avisa em todos os planos, à equipa e ao backoffice, só a quem falta a atualização", async () => {
  assert.deepEqual(await avisos(1, "android/1.0.0"), [], "sem atualizações publicadas não há avisos");
  sair({ product: "android", version: "1.0.1" });
  for (const conta of [1, 2, 3, 4, 5, 6]) {
    const [a, ...resto] = await avisos(conta, "android/1.0.0");
    assert.equal(resto.length, 0);
    assert.deepEqual([a?.id, a?.level, a?.destination], ["security-update-android", "critical", "update"], `conta ${conta}`);
  }
  assert.deepEqual(await avisos(1, "android/1.0.1"), []);
  assert.deepEqual(await avisos(1, "ios/1.0.0"), []);
  assert.deepEqual(await avisos(1), []);
  const [pt, en, es] = await Promise.all(["pt", "en", "es"].map(async (l) => (await avisos(1, "android/1.0.0", l))[0].text));
  assert.match(pt, /Play Store e atualize/); assert.match(en, /security update/); assert.match(es, /actualización de seguridad/);
});

test("extensão de Chrome: a versão vem da chave de cada pessoa", async () => {
  const chave = (await app.pedir(4, "POST", "/api/extension/keys", { label: "Loja" })).corpo.key;
  const usar = async (versao?: string) => {
    assert.equal((await app.pedir(null, "GET", "/api/extension/me", undefined, { Authorization: `Bearer ${chave}`, ...(versao ? { "X-RJ-App": versao } : {}) })).status, 200);
    await new Promise((r) => setTimeout(r, 50)); // a data de uso grava-se à parte
  };
  sair({ product: "extension", version: "0.2.3" });
  await usar("extension/0.2.2");
  assert.deepEqual((await avisos(4)).map((a: any) => [a.id, a.destination]), [["security-update-extension", "extension"]]);
  assert.deepEqual(await avisos(5), [], "o membro da equipa não tem a extensão: o aviso é de quem a usa");
  // A administração também usa a extensão. No backoffice não há essa página: vai sem botão.
  await app.sql("INSERT INTO extension_keys (user_id, key_hash, last_four, last_used_at, app_version) VALUES (6, 'x', 'xxxx', now(), '0.2.2')");
  assert.deepEqual((await avisos(6)).map((a: any) => [a.id, a.destination]), [["security-update-extension", ""]]);
  for (const l of ["pt", "en", "es"]) assert.doesNotMatch((await avisos(4, undefined, l))[0].text, /chrome:\/\/|programador|developer|desarrollador/i, "nunca se manda ligar o modo de programador");
  await usar("extension/0.2.3");
  assert.deepEqual(await avisos(4), []);
  await usar(); // as versões antigas não dizem qual são
  assert.equal((await avisos(4)).length, 1);
  await app.sql("UPDATE extension_keys SET last_used_at = now() - interval '31 days'");
  assert.deepEqual(await avisos(4), [], "uma chave que já não se usa não dá aviso");
});

test("dois passos: a ajuda completa é dos planos pagos; ninguém recebe um pedido de códigos", async () => {
  const instrucoes = async (conta: number, versao?: string) => {
    app.ia.responder = () => ({ text: "Olá" });
    const r = await app.pedir(conta, "POST", "/api/sofia/chat", { message: "Como ligo os dois passos?", language: "pt" }, versao ? { "X-RJ-App": versao } : {});
    assert.equal(r.status, 200, JSON.stringify(r.corpo));
    return String(app.ia.pedidos.at(-1).config.systemInstruction);
  };
  for (const conta of [2, 3, 4, 5, 6]) assert.match(await instrucoes(conta), /«Validação em dois passos»[\s\S]*chave de acesso[\s\S]*códigos de reserva/, `conta ${conta}`);
  const gratuito = await instrucoes(1);
  assert.doesNotMatch(gratuito, /«Validação em dois passos»/);
  assert.match(gratuito, /support\.google\.com\/accounts\/answer\/185839/);
  for (const texto of [gratuito, await instrucoes(2)]) assert.match(texto, /NUNCA pedir palavras-passe/);
  sair({ product: "ios", version: "1.0.1" });
  assert.match(await instrucoes(2, "ios/1.0.0"), /ATUALIZAÇÃO DE SEGURANÇA EM FALTA[\s\S]*App Store/);
  assert.doesNotMatch(await instrucoes(2, "ios/1.0.1"), /ATUALIZAÇÃO DE SEGURANÇA EM FALTA/);
});

test("cada produto diz a sua versão, e o aviso leva a algum lado", () => {
  assert.match(ler("mobile/src/lib/api.ts"), /'X-RJ-App': `\$\{Platform\.OS\}\/\$\{Constants\.expoConfig\?\.version/);
  assert.match(ler("extension/api.js"), /"X-RJ-App": `extension\/\$\{chrome\.runtime\.getManifest\(\)\.version\}`/);
  assert.match(ler("utils/api.ts"), /'X-RJ-App': `site\/\$\{__BUILD_AT__\}`/);
  assert.match(ler("vite.config.ts"), /__BUILD_AT__: JSON\.stringify\(new Date\(\)\.toISOString\(\)\)/);
  assert.match(ler("components/SofiaChat.tsx"), /n\.destination === 'update' \? window\.location\.reload\(\)/);
  const loja = destinoDaSofia("update", "android")!;
  assert.equal(loja.url, `https://play.google.com/store/apps/details?id=${JSON.parse(ler("mobile/app.json")).expo.android.package}`);
  assert.equal(rotuloDestino(loja), "Abrir Play Store");
  assert.equal(destinoDaSofia("update", "ios"), null);
  assert.equal(destinoDaSofia("extension", "android"), null, "a extensão é do computador");
  // Os separadores que a Sofia propõe no site têm de abrir.
  const abre = ler("components/MainApp.tsx").match(/const allowed = new Set\((\[[^\]]+\])\)/)![1];
  for (const tab of [...Object.keys(APP_DESTINATIONS), "extension"]) assert.ok(abre.includes(`'${tab}'`) || ["pricing", "agency", "team"].includes(tab), tab);
});

test("a lista publicada nunca anuncia uma versão que ainda não existe", () => {
  const atual: Record<string, string> = { android: JSON.parse(ler("mobile/app.json")).expo.version, ios: JSON.parse(ler("mobile/app.json")).expo.version, extension: JSON.parse(ler("extension/manifest.json")).version, site: new Date().toISOString() };
  for (const u of publicadas) {
    assert.ok(parseAppClient(`${u.product}/${u.product === "site" ? new Date(u.version).toISOString() : u.version}`), JSON.stringify(u));
    sair(u);
    assert.equal(needsSecurityUpdate({ product: u.product, version: atual[u.product] }), false, `${u.product} ${u.version} ainda não saiu`);
  }
});
