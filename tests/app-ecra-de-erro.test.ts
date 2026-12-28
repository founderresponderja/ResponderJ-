// App: um erro ao desenhar mostra o ecrã de erro em vez de fechar a app (maqueta aprovada a 28/12/2026).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { sanitizeClientError } from "../server/services/error-tracking-logic";

const root = new URL("../mobile/src/", import.meta.url).pathname;
const files = (dir: string): string[] => readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? files(p) : p.endsWith(".tsx") ? [p] : []; });

test("todos os ecrãs têm ecrã de erro (o expo-router procura a exportação «ErrorBoundary»)", () => {
  const nomes = new Set<string>();
  const inteira = ["app/_layout.tsx", "app/(auth)/sign-in.tsx", "app/sso-callback.tsx"];
  for (const f of files(join(root, "app"))) {
    const nome = f.slice(root.length);
    if (nome.endsWith("_layout.tsx") && !inteira.includes(nome)) continue; // o erro sobe para o da raiz
    const s = readFileSync(f, "utf8");
    if (inteira.includes(nome)) { assert.ok(s.includes("export { ErroDaApp as ErrorBoundary } from '@/components/ecra-de-erro';"), `${nome}: falta exportar ErroDaApp`); continue; }
    const ecra = s.match(/^export const ErrorBoundary = ecraDeErro\('([\w-]+)'\);$/m)?.[1];
    assert.ok(ecra, `${nome}: falta exportar ErrorBoundary`);
    assert.ok(!nomes.has(ecra), `${nome}: «${ecra}» já é o nome de outro ecrã`);
    nomes.add(ecra);
  }
  // Os separadores têm menu, os outros precisam de «Voltar»: a lista tem de ser a dos ficheiros de (app).
  const lista = readFileSync(join(root, "components/ecra-de-erro.tsx"), "utf8").match(/SEPARADORES = \[([^\]]*)\]/)![1].match(/[\w-]+/g)!.sort();
  assert.deepEqual(lista, readdirSync(join(root, "app/(app)")).filter((n) => n !== "_layout.tsx").map((n) => n.replace(".tsx", "").replace("index", "inicio")).sort());
});

test("o ecrã de erro tem sempre uma saída e regista a falha; o da raiz não depende de sessão nem de navegação", () => {
  const s = readFileSync(join(root, "components/ecra-de-erro.tsx"), "utf8");
  const [ecra, inteira] = [s.slice(s.indexOf("export const ecraDeErro"), s.indexOf("export function ErroDaApp")), s.slice(s.indexOf("export function ErroDaApp"))];
  for (const p of [ecra, inteira]) { assert.match(p, /registarErro\(error/); assert.match(p, /void retry\(\)/); }
  // Um erro, um registo, com o nome do ecrã que falhou (o usePathname dá o que está à vista).
  assert.match(ecra, /registarErro\(error, ecra\); \}, \[error\]\)/);
  assert.doesNotMatch(ecra, /usePathname/);
  assert.match(ecra, /demoAtual\(\) \? null/);
  assert.match(ecra, /router\.canGoBack\(\) \? router\.back\(\) : router\.replace\('\/'\)/);
  assert.doesNotMatch(inteira, /usePathname|useAuth|router\./);
  assert.doesNotMatch(s, /fontWeight/);
});

test("o servidor aceita o registo da app como erro de ecrã", () => {
  const s = readFileSync(join(root, "lib/registar-erro.ts"), "utf8");
  assert.match(s, /kind: 'react'/);
  assert.doesNotMatch(s, /useApi|getToken/);
  assert.equal(sanitizeClientError({ kind: "react", message: "x", path: "app android /social" }).kind, "react");
});
