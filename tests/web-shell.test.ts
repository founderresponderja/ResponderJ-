// Pedidos do Luís a 30/11/2026: «Olá, nome da conta», o menu lateral não volta ao topo e textos nas 3 línguas.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { greetingName, pick, localeOf } from "../utils/i18n-core.ts";

const main = readFileSync(new URL("../components/MainApp.tsx", import.meta.url), "utf8");

test("«Olá»: primeiro nome; sem nome, a parte do email", () => {
  assert.equal(greetingName("Luís", "Luís Pedrosa", "lfpedrosa@gmail.com"), "Luís");
  assert.equal(greetingName("", "Mafalda Matos", "x@y.pt"), "Mafalda");
  assert.equal(greetingName(null, null, "founder.responderja@gmail.com"), "Founder responderja");
  assert.equal(greetingName(null, null, null), "");
});

test("o ecrã principal mostra a conta em uso", () => {
  assert.match(main, /Olá, \$\{helloName\}/);
  assert.match(main, /accountEmail/);
});

test("menu lateral: o botão é sempre o mesmo componente (antes era recriado e a lista voltava ao topo)", () => {
  assert.match(main, /const NavButton = useMemo\(\(\) => function NavButton/);
  assert.ok(!/const NavButton = \(\{ tab, icon: Icon/.test(main), "definição antiga, recriada em cada render");
});

test("textos do menu em português, inglês e espanhol", () => {
  assert.equal(pick("en", "Reclamações", "Complaints", "Reclamaciones"), "Complaints");
  assert.equal(pick("es", "a", "b", "c"), "c");
  assert.equal(localeOf("en"), "en-GB");
  for (const s of ['label="Reclamações"', 'label="Agency"', 'label="Equipa"', 'label="Extensão de Chrome"', "Ver planos →\n"]) {
    assert.ok(!main.includes(s), `ainda só em português: ${s}`);
  }
});
