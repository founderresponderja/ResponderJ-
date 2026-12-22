// 22/12/2026: só se instala e só se publica o que se usa. Nenhum pacote corre código durante a instalação
// (é por aí que entram os ataques à cadeia de fornecimento do npm).
import { test } from "node:test";
import { arrancarApp } from "./setup/app-inteira.ts";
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

test("os endereços escritos com app.get, app.post… só existem se um ecrã, a app, a extensão ou outro serviço os usar", () => {
  // Os dos «router» não entram aqui: o caminho completo depende de onde cada ficheiro é montado.
  const listar = (p: string) => execSync(`git ls-files --cached --others --exclude-standard ${p}`, { cwd: raiz }).toString().trim().split("\n")
    .filter((f) => /\.(ts|tsx|js)$/.test(f)).map((f) => { try { return read(f); } catch { return ""; } }).join("\n");
  const usam = listar("components lib hooks services utils App.tsx mobile/src extension");
  // As duas de «subscription» saem no PR das contas (#212).
  const deFora = ["/api/billing/webhook", "/api/billing/plans", "/api/billing/subscription", "/api/billing/subscription-status", "/api/platforms/callback", "/api/platforms/sync-now", "/api/platforms/facebook/data-deletion", "/api/incidents/inbound-email"];
  const diretas = [...listar("server/routes server/routes.ts").matchAll(/\bapp\.(?:get|post|put|patch|delete)\(\s*["'`](\/api\/[^"'`:]+)/g)].map((m) => m[1].replace(/\/$/, ""));
  assert.ok(diretas.length > 15, `${diretas.length} endereços encontrados`);
  assert.deepEqual([...new Set(diretas)].filter((r) => !usam.includes(r) && !usam.includes(r.slice(4)) && !deFora.includes(r)), []);
});

test("nenhum texto nem link aponta para responderja.com (não é nosso)", () => {
  const ficheiros = execSync("git ls-files --cached --others --exclude-standard server shared components lib utils api mobile/src extension", { cwd: raiz }).toString().trim().split("\n");
  const maus = ficheiros.filter((f) => { try { return /https?:\/\/[\w.]*responderja\.com|domain: ["']responderja\.com/.test(read(f)); } catch { return false; } });
  assert.deepEqual(maus, []);
});

test("cabeçalhos da API: nada de páginas, e nenhuma promessa que o código não prove", async () => {
  const src = read("server/middleware/security.ts");
  assert.match(src, /default-src 'none'; frame-ancestors 'none'/);
  assert.doesNotMatch(read("server/routes.ts") + src, /X-GDPR-Compliant|X-Portuguese-Law|replit/i);
  // Com a app a correr: os primeiros grupos de endereços ficavam de fora.
  const app = await arrancarApp();
  try {
    for (const caminho of ["/api/account/export", "/api/complaints", "/api/platforms/status", "/api/extension/me", "/api/social/usage", "/api/inbox"]) {
      const { cabecalhos } = await app.pedir(null, "GET", caminho);
      assert.match(cabecalhos.get("content-security-policy") || "", /default-src 'none'/, caminho);
      assert.deepEqual([cabecalhos.get("x-frame-options"), cabecalhos.get("x-content-type-options")], ["DENY", "nosniff"], caminho);
    }
  } finally { await app.fechar(); }
});

test("a Sofia só fala do que os clientes têm: sem respostas automáticas nem análises avançadas", async () => {
  const { knowledgeFor } = await import("../server/sofia/knowledge.ts");
  const texto = knowledgeFor("customer");
  assert.match(texto, /Profissional: 49,99/);
  assert.doesNotMatch(texto, /respostas automáticas|análises avançadas|prepara respostas para as reviews novas/i);
  assert.match(texto, /A app não responde sozinha/);
});
