// Cabeçalhos de segurança das páginas (22/12/2026). Só a API os tinha; as páginas podiam ser abertas dentro de outro site
// (para enganar quem clica em «Publicar» ou «Apagar a conta» sem ver onde). Os testes E2E correm com estes cabeçalhos.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

test("as páginas não podem ser abertas dentro de outro site; a API continua com os cabeçalhos dela", () => {
  const { headers } = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  const regra = headers.find((r: any) => r.headers.some((h: any) => h.key === "X-Frame-Options"));
  assert.equal(regra.has, undefined); // em todos os endereços, não só num
  const vale = (caminho: string) => new RegExp(`^${regra.source}$`).test(caminho);
  for (const pagina of ["/", "/app", "/privacy", "/blog/um-artigo", "/apagar-conta"]) assert.equal(vale(pagina), true, pagina);
  assert.equal(vale("/api/inbox"), false);
  const valor = (nome: string) => regra.headers.find((h: any) => h.key === nome)?.value;
  assert.equal(valor("X-Frame-Options"), "DENY");
  assert.match(valor("Content-Security-Policy"), /frame-ancestors 'none'/);
  assert.equal(valor("X-Content-Type-Options"), "nosniff");
});

test("CSP completa, só em observação: autoriza o código embutido da página pela impressão e nada mais fora da lista", () => {
  const { headers } = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  const csp: string = headers.flatMap((r: any) => r.headers).find((h: any) => h.key === "Content-Security-Policy-Report-Only").value;
  const regra = (nome: string) => csp.split("; ").find((d) => d.startsWith(`${nome} `))!.split(" ").slice(1);
  const embutidos = [...readFileSync(new URL("../index.html", import.meta.url), "utf8").matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.ok(embutidos.length > 0);
  // Mudou o código embutido no index.html? A impressão no vercel.json tem de mudar com ele.
  for (const [, codigo] of embutidos) assert.ok(regra("script-src").includes(`'sha256-${createHash("sha256").update(codigo).digest("base64")}'`));
  assert.ok(!regra("script-src").some((o) => ["'unsafe-inline'", "'unsafe-eval'", "https:", "*"].includes(o)));
  assert.ok(!regra("connect-src").some((o) => ["https:", "*"].includes(o)), "é por aqui que dados roubados sairiam");
});
