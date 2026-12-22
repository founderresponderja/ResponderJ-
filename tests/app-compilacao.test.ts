// 22/12/2026: a app Android não compilava desde 14/12 e ninguém sabia. Os textos de permissão do iPhone iam parar
// ao projeto Android só nas traduções, a verificação da Google recusava a app, e o GitHub ficava verde na mesma.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { lerRegisto, resumo } from "../mobile/scripts/registo-expo.mjs";

const ler = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("textos por língua: os do iPhone ficam só no iPhone", () => {
  const { locales } = JSON.parse(ler("mobile/app.json")).expo;
  assert.deepEqual(Object.keys(locales).sort(), ["en", "es", "pt"]);
  for (const [lingua, caminho] of Object.entries<string>(locales)) {
    const textos = JSON.parse(ler(`mobile/${caminho}`));
    // Fora de «ios», o Expo escreve o texto em values-b+<língua>/strings.xml e não em values/strings.xml:
    // o lintVitalRelease para a compilação com «ExtraTranslation».
    assert.deepEqual(Object.keys(textos), ["ios"], lingua);
    assert.ok(textos.ios.NSPhotoLibraryAddUsageDescription, lingua);
  }
});

test("GitHub: a compilação de teste espera pelo resultado da Expo e mostra porque falhou", () => {
  const yml = ler(".github/workflows/mobile-build.yml");
  const compilar = yml.match(/run: eas build .*/)?.[0] ?? "";
  assert.ok(compilar, "o passo que compila na Expo");
  assert.doesNotMatch(compilar, /--no-wait/, "sem esperar, o GitHub fica verde mesmo que a Expo falhe");
  assert.match(yml, /if: always\(\)\n\s+shell: bash\n\s+run: node scripts\/registo-expo\.mjs/);
});

test("GitHub: um pedido de merge que mexa na configuração da app compila mesmo a app Android", () => {
  const yml = ler(".github/workflows/mobile-android.yml");
  for (const p of ["mobile/app.json", "mobile/package-lock.json", "mobile/locales/**", "mobile/plugins/**", "mobile/.npmrc"]) assert.ok(yml.includes(`"${p}"`), p);
  assert.match(yml, /expo prebuild --platform android/);
  assert.match(yml, /gradlew :app:assembleRelease/);
  assert.doesNotMatch(yml, /secrets\./, "corre em pedidos de merge: sem chaves");
});

test("Firebase: entra só quando a Expo tem o ficheiro, e os ficheiros nunca vão para o repositório", () => {
  const config = createRequire(import.meta.url)("../mobile/app.config.js");
  const base = JSON.parse(ler("mobile/app.json")).expo;
  const antes = process.env.GOOGLE_SERVICES_JSON;
  try {
    delete process.env.GOOGLE_SERVICES_JSON;
    assert.deepEqual(config({ config: base }), base);
    process.env.GOOGLE_SERVICES_JSON = "/tmp/exemplo/google-services.json";
    assert.deepEqual(config({ config: base }), { ...base, android: { ...base.android, googleServicesFile: "/tmp/exemplo/google-services.json" } });
  } finally {
    if (antes === undefined) delete process.env.GOOGLE_SERVICES_JSON; else process.env.GOOGLE_SERVICES_JSON = antes;
  }
  const { build } = JSON.parse(ler("mobile/eas.json"));
  assert.deepEqual([build.preview.environment, build.production.environment], ["preview", "production"]);
  for (const f of ["mobile/google-services.json", "responder-ja-firebase-adminsdk-abc12-0123456789.json"])
    assert.equal(spawnSync("git", ["check-ignore", "-q", f], { cwd: new URL("..", import.meta.url) }).status, 0, f);
});

const linha = (o: object) => JSON.stringify(o);
const registo = [
  linha({ phase: "PREBUILD", marker: "START_PHASE", msg: "Start phase: PREBUILD" }),
  linha({ phase: "PREBUILD", marker: "END_PHASE", result: "success", msg: "End phase: PREBUILD" }),
  linha({ phase: "RUN_GRADLEW", marker: "START_PHASE", msg: "Start phase: RUN_GRADLEW" }),
  linha({ phase: "RUN_GRADLEW", msg: "\u001b[31m> Task :app:lintVitalRelease FAILED\u001b[0m" }),
  "linha que não é JSON",
  linha({ phase: "RUN_GRADLEW", msg: "", err: { message: "motivo só em err" } }),
  linha({ phase: "RUN_GRADLEW", marker: "END_PHASE", result: "failed", msg: "End phase: RUN_GRADLEW" }),
  linha({ phase: "FAIL_BUILD", marker: "END_PHASE", result: "failed", msg: "End phase: FAIL_BUILD" }),
].join("\n");
const compilacao = (mais: object) => ({
  id: "b1", platform: "ANDROID", status: "ERRORED", error: { message: "Gradle build failed" },
  logFileUrls: ["https://exemplo.invalid/registo?assinatura=abc"], app: { slug: "app", ownerAccount: { name: "conta" } }, ...mais,
});

test("registo da Expo: mostra a primeira fase que falhou, sem cores nem endereços assinados", async () => {
  assert.deepEqual(lerRegisto(registo), { fase: "RUN_GRADLEW", linhas: ["Start phase: RUN_GRADLEW", "> Task :app:lintVitalRelease FAILED", "motivo só em err", "End phase: RUN_GRADLEW"] });
  const pedidos: string[] = [];
  const texto = await resumo([compilacao({})], async (u: string) => { pedidos.push(u); return new Response(registo); });
  assert.deepEqual(pedidos, ["https://exemplo.invalid/registo?assinatura=abc"]);
  assert.match(texto, /^ANDROID: ERRORED\nhttps:\/\/expo\.dev\/accounts\/conta\/projects\/app\/builds\/b1\nGradle build failed\n/);
  assert.match(texto, /RUN_GRADLEW:\n```text\n[\s\S]*lintVitalRelease FAILED[\s\S]*\n```$/);
  assert.doesNotMatch(texto, /assinatura=abc/);
});

test("registo da Expo: sem acesso ao registo, diz o estado, a página e que não o conseguiu ler", async () => {
  const semRede = async (u: string) => { throw new Error(`fetch failed ${u}`); };
  const recusado = async () => new Response("não", { status: 403 });
  for (const buscar of [semRede, recusado]) {
    const texto = await resumo([compilacao({}), compilacao({ id: "b2", status: "FINISHED" })], buscar);
    assert.match(texto, /ANDROID: ERRORED[\s\S]*Não consegui ler o registo[\s\S]*ANDROID: FINISHED/);
    assert.doesNotMatch(texto, /assinatura=abc/);
  }
});

test("registo da Expo: o do iPhone não se mostra (pode trazer o nome do titular da conta Apple)", async () => {
  const texto = await resumo([compilacao({ platform: "IOS", error: { message: "common name = Apple Distribution: Rita Inventada (ABCDE12345)" } })], async () => { throw new Error("não devia pedir"); });
  assert.match(texto, /IOS: ERRORED/);
  assert.doesNotMatch(texto, /Rita|ABCDE12345/);
});

test("registo da Expo: só há verde com todas as apps feitas", () => {
  const pasta = mkdtempSync(join(tmpdir(), "expo-"));
  const saida = (conteudo?: string) => {
    const f = join(pasta, "build.json");
    if (conteudo === undefined) rmSync(f, { force: true }); else writeFileSync(f, conteudo);
    return spawnSync(process.execPath, ["mobile/scripts/registo-expo.mjs", f], { cwd: new URL("..", import.meta.url) }).status;
  };
  const feita = compilacao({ status: "FINISHED" });
  assert.equal(saida(JSON.stringify([feita])), 0);
  assert.equal(saida(JSON.stringify([feita, compilacao({ status: "CANCELED" })])), 1, "cancelada");
  assert.equal(saida(""), 1, "a Expo não respondeu");
  assert.equal(saida(), 1, "o passo anterior nem chegou a correr");
  rmSync(pasta, { recursive: true });
});
