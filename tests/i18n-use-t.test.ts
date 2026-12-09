// 09/12/2026: na página Reclamações aparecia «Muitas requisições. Tente novamente em 1 minuto.» em
// ciclo. useT() devolvia uma função nova em cada desenho; ComplaintsPage tinha-a nas dependências de
// api → load → useEffect, e voltava a carregar sem parar (~1600 pedidos por segundo no Chrome) até o
// servidor responder 429. useT passa a devolver a mesma função enquanto a língua não muda.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("useT devolve a mesma função enquanto a língua não muda (useCallback com [lang])", () => {
  const src = read("utils/i18n.tsx");
  const fn = src.slice(src.indexOf("export function useT()"));
  assert.match(fn, /return useCallback\(\(pt: string, en: string, es: string\) => pick\(lang, pt, en, es\), \[lang\]\);/);
});

test("Reclamações: carregar depende de api/query estáveis (t só muda com a língua)", () => {
  const src = read("components/ComplaintsPage.tsx");
  assert.match(src, /const t = useT\(\);/);
  assert.match(src, /\}, \[getToken, t\]\);/);
  assert.match(src, /useEffect\(\(\) => \{ load\(\); \}, \[load\]\);/);
});
