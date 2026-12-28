// App: um erro ao desenhar mostra o ecrã de erro em vez de fechar a app (maqueta aprovada a 28/12/2026).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { sanitizeClientError } from "../server/services/error-tracking-logic";

const root = new URL("../mobile/src/", import.meta.url).pathname;
const files = (dir: string): string[] => readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? files(p) : p.endsWith(".tsx") ? [p] : []; });

test("todos os ecrãs têm ecrã de erro (o expo-router procura a exportação «ErrorBoundary»)", () => {
  const inteira = ["app/_layout.tsx", "app/(auth)/sign-in.tsx", "app/sso-callback.tsx"];
  for (const f of files(join(root, "app"))) {
    const nome = f.slice(root.length);
    if (nome.endsWith("_layout.tsx") && !inteira.includes(nome)) continue; // o erro sobe para o da raiz
    const peca = inteira.includes(nome) ? "ErroDaApp" : "EcraDeErro";
    assert.ok(readFileSync(f, "utf8").includes(`export { ${peca} as ErrorBoundary } from '@/components/ecra-de-erro';`), `${nome}: falta exportar ${peca}`);
  }
});

test("o ecrã de erro tem sempre uma saída e regista a falha; o da raiz não depende de sessão nem de navegação", () => {
  const s = readFileSync(join(root, "components/ecra-de-erro.tsx"), "utf8");
  const [ecra, inteira] = [s.slice(s.indexOf("export function EcraDeErro"), s.indexOf("export function ErroDaApp")), s.slice(s.indexOf("export function ErroDaApp"))];
  for (const p of [ecra, inteira]) { assert.match(p, /registarErro\(error/); assert.match(p, /void retry\(\)/); }
  assert.match(ecra, /router\.push\('\/reportar'\)/);
  assert.match(ecra, /router\.canDismiss\(\) \?[^\n]*router\.back\(\)/);
  assert.doesNotMatch(inteira, /usePathname|useAuth|router\./);
  assert.doesNotMatch(s, /fontWeight/);
});

test("o servidor aceita o registo da app como erro de ecrã", () => {
  const s = readFileSync(join(root, "lib/registar-erro.ts"), "utf8");
  assert.match(s, /kind: 'react'/);
  assert.doesNotMatch(s, /useApi|getToken/);
  assert.equal(sanitizeClientError({ kind: "react", message: "x", path: "app android /social" }).kind, "react");
});
