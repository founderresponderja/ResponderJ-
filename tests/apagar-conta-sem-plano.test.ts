// RJ-11.5 (maqueta aprovada a 15/12/2026): sem plano ativo nem teste, o site mostrava só
// «Escolha o seu plano» (e, com o teste acabado, uma janela que só deixava mudar para Essencial).
// Não havia forma de apagar a conta, descarregar os dados nem sair (RGPD, artigos 17.º e 20.º).
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const app = read("App.tsx");

// O ramo «sem plano» do App: depois do MainApp e antes das páginas públicas.
function ramoSemPlano(): string {
  const i = app.indexOf("(subscription.status === 'active' || subscription.isTrialing) ? (\n              <MainApp");
  assert.ok(i >= 0, "ramo do MainApp não encontrado");
  const j = app.indexOf("{currentView === 'about'", i);
  assert.ok(j > i, "fim do ramo não encontrado");
  return app.slice(i, j);
}

test("o servidor só pede sessão iniciada para exportar e apagar (não pede plano)", () => {
  const conta = read("server/routes/account.ts");
  assert.match(conta, /router\.get\("\/export", requireAuth, /);
  assert.match(conta, /router\.post\("\/delete", requireAuth, /);
});

test("o ecrã de planos sem plano tem «Privacidade e dados» e «Sair»", () => {
  const r = ramoSemPlano();
  const pricing = r.indexOf("<PricingPage");
  assert.ok(pricing > 0, "PricingPage não encontrada");
  const faixa = r.slice(0, pricing);
  assert.match(faixa, /Não tem um plano ativo\. Pode descarregar os seus dados ou apagar a conta em Privacidade e dados\./);
  assert.match(faixa, /onClick=\{\(\) => setSemPlanoDados\(true\)\}/);
  assert.match(faixa, /onClick=\{sairSemPlano\}/);
});

test("a janela de fim de teste também tem «Privacidade e dados» e «Sair», com «Mudar para Essencial» à frente", () => {
  const r = ramoSemPlano();
  const i = r.indexOf("subscription.status === 'expired' &&");
  assert.ok(i >= 0, "janela de fim de teste não encontrada");
  const janela = r.slice(i);
  const essencial = janela.indexOf("'Mudar para Essencial'");
  const dados = janela.indexOf("onClick={() => setSemPlanoDados(true)}");
  const sair = janela.indexOf("onClick={sairSemPlano}");
  assert.ok(essencial >= 0 && dados >= 0 && sair >= 0, "faltam botões na janela");
  assert.ok(essencial < dados && dados < sair, "ordem: Mudar para Essencial, Privacidade e dados, Sair");
  assert.equal((janela.match(/min-h-11/g) || []).length >= 3, true, "os 3 botões com pelo menos 44 px de altura");
});

test("«Privacidade e dados» abre o mesmo ecrã da área de cliente, com «Voltar aos planos»", () => {
  assert.match(ramoSemPlano(), /semPlanoDados \? \(\n\s+<NoPlanPrivacyView onBack=\{\(\) => setSemPlanoDados\(false\)\} \/>/);
  assert.ok(existsSync(new URL("../components/NoPlanPrivacyView.tsx", import.meta.url)));
  const v = read("components/NoPlanPrivacyView.tsx");
  assert.match(v, /<PrivacyDataPage hideTitle \/>/);
  assert.match(v, /backLabel=\{t\('Voltar aos planos', 'Back to plans', 'Volver a los planes'\)\}/);
  // O ecrã tem o seu próprio <main>: o App não pode pôr outro à volta.
  assert.match(v, /<main /);
  assert.match(app, /\|\| \(semPlano && semPlanoDados\)/);
});

test("«Sair» só volta à página inicial se a sessão terminar mesmo; senão avisa (revisão do #170)", () => {
  const i = app.indexOf("const sairSemPlano = async () => {");
  assert.ok(i >= 0, "sairSemPlano não encontrado");
  const f = app.slice(i, app.indexOf("\n  };", i));
  assert.doesNotMatch(f, /signOut\(\)\.catch\(\(\) => \{\}\)/, "o erro do fim de sessão não pode ser engolido");
  const sair = f.indexOf("await signOut();");
  const erro = f.indexOf("notifyError(tr('Não foi possível terminar a sessão. Tente novamente.'");
  const voltar = f.indexOf("handleNavigation('landing');");
  assert.ok(sair >= 0 && erro > sair && voltar > erro, "signOut, depois aviso com return, depois página inicial");
  assert.match(f.slice(erro, voltar), /return;/);
});

test("com erro ao ler a subscrição: ecrã de erro com «Tentar novamente» e «Sair», sem planos nem faixa (maqueta de 15/12/2026)", () => {
  const r = ramoSemPlano();
  const erro = r.indexOf(") : subscription.error ? (");
  const planos = r.indexOf("<PricingPage");
  assert.ok(erro >= 0 && erro < planos, "o ecrã de erro vem antes dos planos");
  const ecra = r.slice(erro, r.indexOf(") : semPlanoDados ? (", erro));
  assert.match(ecra, /'Não foi possível carregar o seu plano'/);
  assert.match(ecra, /await subscription\.refresh\(\)/);
  assert.match(ecra, /'Tentar novamente'/);
  assert.match(ecra, /onClick=\{sairSemPlano\}/);
  assert.doesNotMatch(ecra, /Não tem um plano ativo/);
});

test("janela de fim de teste: foco preso dentro (DialogPanel), sem Escape, e pode deslocar-se em ecrãs pequenos", () => {
  const r = ramoSemPlano();
  const i = r.indexOf("subscription.status === 'expired' &&");
  assert.ok(i >= 0, "janela de fim de teste não encontrada");
  const janela = r.slice(i, r.indexOf("</DialogPanel>", i));
  // DialogPanel = useDialogA11y: foco no 1.º botão («Mudar para Essencial»), Tab preso, foco devolvido ao fechar.
  assert.match(janela, /<DialogPanel labelledBy="fim-teste-titulo" className=/);
  assert.doesNotMatch(janela, /onClose=/, "a janela não tem «fechar»: Escape não a pode fechar");
  assert.match(janela, /<h3 id="fim-teste-titulo"/);
  const primeiro = janela.indexOf("<button");
  assert.ok(primeiro >= 0 && janela.indexOf("'Mudar para Essencial'") > primeiro && janela.indexOf("'Mudar para Essencial'") < janela.indexOf("<button", primeiro + 1), "o 1.º botão (que recebe o foco) é «Mudar para Essencial»");
  assert.match(r, /bg-black\/60 p-4 overflow-y-auto/);
  assert.match(app, /import DialogPanel from '\.\/components\/ui\/DialogPanel';/);
});
