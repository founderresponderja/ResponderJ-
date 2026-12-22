// 22/12/2026: só se instala o que se usa, e nenhum pacote corre código durante a instalação
// (é por aí que entram os ataques à cadeia de fornecimento do npm).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { builtinModules } from "node:module";

const raiz = new URL("../", import.meta.url);
const read = (p: string) => readFileSync(new URL(p, raiz), "utf8");
const pkg = JSON.parse(read("package.json"));

test("nenhum pacote corre código ao instalar, no site e na app", () => {
  for (const f of [".npmrc", "mobile/.npmrc"]) assert.match(read(f), /^ignore-scripts=true$/m, f);
  assert.match(JSON.parse(read("vercel.json")).installCommand, /^npm ci\b/, "a Vercel instala exatamente o que está no package-lock.json");
  const antesOuDepois = Object.keys(pkg.scripts).filter((s) => pkg.scripts[s.replace(/^(pre|post)/, "")] && /^(pre|post)/.test(s));
  assert.deepEqual(antesOuDepois, [], "com ignore-scripts, os scripts «pre…» e «post…» não correm");
});

test("não há pacotes com o nome de módulos do próprio Node (nunca seriam usados)", () => {
  const todos = [...Object.keys(pkg.dependencies), ...Object.keys(pkg.devDependencies)];
  assert.deepEqual(todos.filter((d) => builtinModules.includes(d)), []);
});

test("todas as dependências de produção são mesmo importadas", () => {
  const ficheiros = execSync("git ls-files --cached --others --exclude-standard", { cwd: raiz }).toString().trim().split("\n")
    .filter((f) => /\.(ts|tsx|mjs)$/.test(f) && !/^(tests|mobile|extension)\//.test(f));
  const codigo = ficheiros.map((f) => { try { return read(f); } catch { return ""; } }).join("\n");
  const semUso = Object.keys(pkg.dependencies).filter((d) => !new RegExp(`(from|import)\\s*\\(?\\s*["']${d.replace(/[/.]/g, "\\$&")}(/[^"']*)?["']`).test(codigo));
  assert.deepEqual(semUso, []);
});

test("GitHub: ações numa versão exata e chaves só depois de instalar", () => {
  for (const f of readdirSync(new URL(".github/workflows/", raiz))) {
    const yml = read(`.github/workflows/${f}`);
    for (const [, uso] of yml.matchAll(/uses:\s*(\S+)/g)) assert.match(uso, /@[0-9a-f]{40}$/, `${f}: ${uso}`);
    assert.match(yml, /^permissions:\n  contents: read$/m, `${f}: só leitura`);
    assert.doesNotMatch(yml, /eas-version:\s*latest/, f);
    const token = yml.indexOf("secrets.EXPO_TOKEN");
    if (token !== -1) assert.ok(yml.indexOf("run: npm ci") !== -1 && yml.indexOf("run: npm ci") < token, `${f}: a chave da Expo entra antes de instalar`);
  }
});
