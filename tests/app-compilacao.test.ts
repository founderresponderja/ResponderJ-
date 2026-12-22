// 22/12/2026: a app Android não compilava desde 14/12 e ninguém sabia. Os textos de permissão do iPhone iam parar
// ao projeto Android só nas traduções, a verificação da Google recusava a app, e o GitHub ficava verde na mesma.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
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

const linha = (o: object) => JSON.stringify(o);
const registo = [
  linha({ phase: "PREBUILD", marker: "START_PHASE", msg: "Start phase: PREBUILD" }),
  linha({ phase: "PREBUILD", marker: "END_PHASE", result: "success", msg: "End phase: PREBUILD" }),
  linha({ phase: "RUN_GRADLEW", marker: "START_PHASE", msg: "Start phase: RUN_GRADLEW" }),
  linha({ phase: "RUN_GRADLEW", msg: "\u001b[31m> Task :app:lintVitalRelease FAILED\u001b[0m" }),
  "linha que não é JSON",
  linha({ phase: "RUN_GRADLEW", marker: "END_PHASE", result: "failed", msg: "End phase: RUN_GRADLEW" }),
  linha({ phase: "FAIL_BUILD", marker: "END_PHASE", result: "failed", msg: "End phase: FAIL_BUILD" }),
].join("\n");

test("registo da Expo: mostra a primeira fase que falhou, sem cores nem endereços assinados", async () => {
  assert.deepEqual(lerRegisto(registo), { fase: "RUN_GRADLEW", linhas: ["Start phase: RUN_GRADLEW", "> Task :app:lintVitalRelease FAILED", "End phase: RUN_GRADLEW"] });
  const build = { id: "b1", platform: "ANDROID", status: "ERRORED", error: { message: "Gradle build failed" }, logFileUrls: ["https://exemplo.invalid/registo?assinatura=abc"], app: { slug: "app", ownerAccount: { name: "conta" } } };
  const pedidos: string[] = [];
  const texto = await resumo([build], async (u: string) => { pedidos.push(u); return new Response(registo); });
  assert.deepEqual(pedidos, build.logFileUrls);
  assert.match(texto, /ANDROID: ERRORED, Gradle build failed/);
  assert.match(texto, /https:\/\/expo\.dev\/accounts\/conta\/projects\/app\/builds\/b1/);
  assert.match(texto, /RUN_GRADLEW[\s\S]*lintVitalRelease FAILED/);
  assert.doesNotMatch(texto, /assinatura=abc/);
});

test("registo da Expo: se a compilação correu bem, não vai buscar o registo", async () => {
  const texto = await resumo([{ id: "b2", platform: "ANDROID", status: "FINISHED", logFileUrls: ["https://exemplo.invalid/x"], app: { slug: "app", ownerAccount: { name: "conta" } } }], async () => { throw new Error("não devia pedir"); });
  assert.match(texto, /ANDROID: FINISHED/);
});
