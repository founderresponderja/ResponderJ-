// Retirar uma resposta já publicada no Google ou no Facebook (maqueta aprovada a 15/12/2026).
// Torna verdade o aviso de apagar a conta: «pode apagá-las antes, na Caixa de entrada».
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { plataformaParaRetirar } from "../shared/retirar-resposta.ts";
import { plataformaParaRetirar as daApp } from "../mobile/src/lib/inbox.ts";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const base = { is_published: true, response_id: 7 };

describe("plataformaParaRetirar", () => {
  const casos: Array<[any, "google" | "facebook" | null]> = [
    [{ ...base, platform: "google", external_id: "accounts/1/locations/2/reviews/3" }, "google"],
    [{ ...base, platform: "facebook", external_id: "123_456" }, "facebook"],
    [{ ...base, platform: "tripadvisor", external_id: "ta-1" }, null], // publicada à mão
    [{ ...base, platform: "booking", external_id: "bk-1" }, null],
    [{ ...base, platform: "google", external_id: "manual:abc" }, null], // avaliação adicionada à mão
    [{ ...base, platform: "google", external_id: null }, null],
    [{ ...base, is_published: false, platform: "google", external_id: "g" }, null],
    [{ ...base, response_id: null, platform: "google", external_id: "g" }, null],
  ];
  test("só Google e Facebook, publicadas pela app", () => {
    for (const [item, esperado] of casos) assert.equal(plataformaParaRetirar(item), esperado, JSON.stringify(item));
  });
  test("a app decide igual à web", () => {
    for (const [item] of casos) assert.equal(daApp(item), plataformaParaRetirar(item), JSON.stringify(item));
  });
});

test("web: botão na resposta publicada e janela de confirmação acessível", () => {
  const inbox = read("components/Inbox.tsx");
  assert.match(inbox, /\{plataformaParaRetirar\(selectedItem\) && \(\s*<button type="button" onClick=\{\(\) => setConfirmUnpublish\(true\)\}/);
  assert.match(inbox, /<DialogPanel onClose=\{[^}]*\} labelledBy="dlg-unpublish"/);
  assert.match(inbox, /fetch\(`\/api\/inbox\/\$\{selectedItem\.id\}\/unpublish`/);
  assert.match(inbox, /Fica aqui como aprovada e pode publicá-la outra vez\./);
});

test("web: depois de retirar, a avaliação fica no ecrã e o foco vai para «Publicar» (revisão do #166)", () => {
  const inbox = read("components/Inbox.tsx");
  const i = inbox.indexOf("const executeUnpublish");
  // Depois de retirar com sucesso (num 409, a resposta mudou na plataforma e a lista volta a ser pedida).
  const fn = inbox.slice(inbox.indexOf("// Atualiza só esta avaliação", i), inbox.indexOf("}, [selectedItem, getToken, fetchInbox, lang]);", i));
  assert.match(fn, /setItems\(\(prev\) => prev\.map\(\(it\) => \(it\.id === id \? \{ \.\.\.it, is_published: false, published_at: null \} : it\)\)\)/);
  assert.doesNotMatch(fn, /fetchInbox\(\)/, "voltar a pedir a lista com o filtro «Respondidas» tirava a avaliação do ecrã");
  assert.match(fn, /document\.getElementById\('rj-publish-btn'\)\?\.focus\(\)/);
  assert.match(inbox, /id="rj-publish-btn"/);
});

test("app: confirmação, pedido e estado volta a aprovada", () => {
  const review = read("mobile/src/app/review/[id].tsx");
  assert.match(review, /Alert\.alert\(\s*t\(`Retirar a resposta do \$\{nome\}\?`/);
  assert.match(review, /api\(`\/inbox\/\$\{item\.id\}\/unpublish`/);
  assert.match(review, /mudar\(\{ is_published: false \}\);/);
  assert.match(review, /\{plataformaParaRetirar\(item\) \? \(/);
});

test("servidor: os erros das plataformas ficam no registo e não vão para o navegador", () => {
  const routes = read("server/routes/inbox.ts");
  assert.doesNotMatch(routes, /detail: error\?\.message/);
  assert.match(routes, /console\.error\("\[inbox\] plataforma falhou:", error\?\.message\);/);
});
