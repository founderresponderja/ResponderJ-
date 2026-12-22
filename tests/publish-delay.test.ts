// Publicar com 30 s para desfazer (22/12/2026): fechar a página, bloquear o telemóvel ou publicar outra a seguir
// não pode perder a resposta. Antes, o temporizador morria com a página e a segunda publicação cancelava a primeira.
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { publishAfterDelay, waitingPublishes } from "../utils/publish-delay.ts";

function pagina(aparelho: "telemóvel" | "computador" = "telemóvel") {
  const doc = Object.assign(new EventTarget(), { visibilityState: "visible" });
  const win = Object.assign(new EventTarget(), { matchMedia: (q: string) => ({ matches: q === "(pointer: coarse)" && aparelho === "telemóvel" }) });
  const enviados: (string | null)[] = [];
  let pedidos = 0;
  const publicar = () => publishAfterDelay<string>({ delayMs: 30_000, prepare: async () => `sessao-${++pedidos}`, send: (h) => enviados.push(h), doc: doc as any, win: win as any });
  const esconder = () => { doc.visibilityState = "hidden"; doc.dispatchEvent(new Event("visibilitychange")); };
  return { doc, win, enviados, publicar, esconder };
}
const agora = () => new Promise<void>((r) => setImmediate(r));

test("sem sair da página: envia uma vez aos 30 s, com a sessão pedida na altura", (t) => {
  mock.timers.enable({ apis: ["setTimeout", "setInterval"] }); t.after(() => mock.timers.reset());
  const p = pagina(); p.publicar();
  mock.timers.tick(29_999); assert.deepEqual(p.enviados, []);
  mock.timers.tick(1); assert.deepEqual(p.enviados, [null]);
  p.esconder(); p.win.dispatchEvent(new Event("pagehide")); mock.timers.tick(60_000);
  assert.deepEqual(p.enviados, [null]);
});

test("no telemóvel, esconder ou fechar a página envia logo, uma só vez, com a sessão já preparada", async (t) => {
  mock.timers.enable({ apis: ["setTimeout", "setInterval"] }); t.after(() => mock.timers.reset());
  const p = pagina(); p.publicar(); await agora();
  mock.timers.tick(20_000); await agora(); // duas renovações: a sessão dura 1 minuto
  p.esconder(); p.win.dispatchEvent(new Event("pagehide")); mock.timers.tick(60_000);
  assert.deepEqual(p.enviados, ["sessao-3"]);
});

test("no computador, ir a outro separador não publica nem tira o «Desfazer»; fechar a página publica", async (t) => {
  mock.timers.enable({ apis: ["setTimeout", "setInterval"] }); t.after(() => mock.timers.reset());
  const p = pagina("computador"); const envio = p.publicar(); await agora();
  p.esconder(); mock.timers.tick(20_000);
  assert.deepEqual(p.enviados, []);
  envio.cancel(); mock.timers.tick(60_000);
  assert.deepEqual(p.enviados, []);
  p.publicar(); await agora(); p.win.dispatchEvent(new Event("pagehide"));
  assert.equal(p.enviados.length, 1);
});

test("desfazer: não envia, nem ao fechar a página", async (t) => {
  mock.timers.enable({ apis: ["setTimeout", "setInterval"] }); t.after(() => mock.timers.reset());
  const p = pagina(); const envio = p.publicar(); await agora();
  envio.cancel(); p.esconder(); envio.now(); mock.timers.tick(60_000);
  assert.deepEqual(p.enviados, []);
});

test("sair da Caixa de entrada e voltar: a publicação à espera continua registada", () => {
  const p = pagina(); const envio = p.publicar();
  let avisos = 0; const parar = waitingPublishes.subscribe(() => { avisos++; });
  const antes = waitingPublishes.get();
  waitingPublishes.add(7, envio);
  assert.notEqual(waitingPublishes.get(), antes); // lista nova: o React só redesenha se mudar
  assert.equal(waitingPublishes.get().has(7), true);
  waitingPublishes.remove(7); parar(); envio.cancel();
  assert.deepEqual([waitingPublishes.get().size, avisos], [0, 2]);
});
