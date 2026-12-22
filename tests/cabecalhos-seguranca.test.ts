// Cabeçalhos de segurança das páginas (22/12/2026). Só a API os tinha; as páginas podiam ser abertas dentro de outro site
// (para enganar quem clica em «Publicar» ou «Apagar a conta» sem ver onde). Os testes E2E correm com estes cabeçalhos.
import { test } from "node:test";
import assert from "node:assert/strict";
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
