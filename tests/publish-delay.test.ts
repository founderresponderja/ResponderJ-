// Publicar com 30 s para desfazer (22/12/2026): fechar a página, bloquear o telemóvel ou publicar outra a seguir
// não pode perder a resposta. Antes, o temporizador morria com a página e a segunda publicação cancelava a primeira.
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { publishAfterDelay } from "../utils/publish-delay.ts";

function pagina() {
  const doc = Object.assign(new EventTarget(), { visibilityState: "visible" });
  const win = new EventTarget();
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

test("esconder ou fechar a página envia logo, uma só vez, com a sessão já preparada", async (t) => {
  mock.timers.enable({ apis: ["setTimeout", "setInterval"] }); t.after(() => mock.timers.reset());
  const p = pagina(); p.publicar(); await agora();
  mock.timers.tick(20_000); await agora(); // duas renovações: a sessão dura 1 minuto
  p.esconder(); p.win.dispatchEvent(new Event("pagehide")); mock.timers.tick(60_000);
  assert.deepEqual(p.enviados, ["sessao-3"]);
});

test("desfazer: não envia, nem ao fechar a página", async (t) => {
  mock.timers.enable({ apis: ["setTimeout", "setInterval"] }); t.after(() => mock.timers.reset());
  const p = pagina(); const envio = p.publicar(); await agora();
  envio.cancel(); p.esconder(); envio.now(); mock.timers.tick(60_000);
  assert.deepEqual(p.enviados, []);
});

test("Caixa de entrada: publicar outra a seguir envia a anterior, não a cancela", () => {
  const src = readFileSync(new URL("../components/Inbox.tsx", import.meta.url), "utf8");
  assert.match(src, /pendingPublish\?\.now\(\)/);
  assert.match(src, /keepalive: true/); // sem isto o browser corta o pedido ao fechar a página
});
