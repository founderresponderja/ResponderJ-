// App: aspeto, língua e contas de demonstração (maquetas 6B, 6C, 7 e 8, aprovadas a 23/12/2026).
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { aplicarCores, colors, CORES, fundoPerigo, marcaEscura } from "../mobile/src/theme.ts";
import { ficaEscuro, lerAspeto, lerLingua } from "../mobile/src/lib/preferencias-core.ts";
import { ouvirEcras } from "../mobile/src/lib/ecras.ts";
import { cabecalhoDemo, definirDemo, demoAtual, donoDosDados } from "../mobile/src/lib/demo.ts";
import { limparDadosDaConta, mudarDemo } from "../mobile/src/lib/conta.ts";
import { guardarItens, itemEmCache } from "../mobile/src/lib/inbox.ts";
import { iniciais } from "../mobile/src/lib/i18n-core.ts";
import { papelDe } from "../mobile/src/lib/plans.ts";

const src = fileURLToPath(new URL("../mobile/src/", import.meta.url));
const ler = (f: string) => readFileSync(join(src, f), "utf8");
afterEach(() => { definirDemo(null); aplicarCores(false); });

test("letras legíveis nos dois modos (contraste mínimo 4,5:1)", () => {
  const luz = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const c = (a: string, b: string) => (Math.max(luz(a), luz(b)) + 0.05) / (Math.min(luz(a), luz(b)) + 0.05);
  for (const [modo, k] of Object.entries(CORES)) {
    const pares: [string, string][] = [["#FFFFFF", k.fundoMarca], ["#FFFFFF", k.cabecalho], ["#FFFFFF", fundoPerigo], [marcaEscura, k.destaque], [k.faixaTexto, k.faixa], [k.iniciaisTexto, k.iniciais], [k.separador, k.cartao], [k.sucesso, k.cartao]];
    for (const letra of [k.texto, k.textoSecundario, k.marca, k.aviso, k.perigo]) pares.push([letra, k.fundo], [letra, k.cartao]);
    for (const [a, b] of pares) assert.ok(c(a, b) >= 4.5, `${modo}: ${a} em ${b} = ${c(a, b).toFixed(2)}`);
  }
});

test("«Como o telemóvel» vem ligado; valores estragados não contam", () => {
  assert.equal(lerAspeto(null), "telemovel"); assert.equal(lerAspeto("azul"), "telemovel"); assert.equal(lerAspeto("escuro"), "escuro");
  assert.equal(lerLingua(undefined), "telemovel"); assert.equal(lerLingua("fr"), "telemovel"); assert.equal(lerLingua("es"), "es");
  assert.deepEqual([ficaEscuro("telemovel", true), ficaEscuro("telemovel", false), ficaEscuro("claro", true), ficaEscuro("escuro", false)], [true, false, false, true]);
  aplicarCores(true); assert.equal(colors.fundo, CORES.escuras.fundo);
  aplicarCores(false); assert.equal(colors.fundo, CORES.claras.fundo);
  assert.equal(JSON.parse(readFileSync(new URL("../mobile/app.json", import.meta.url), "utf8")).expo.userInterfaceStyle, "automatic");
});

test("todos os ecrãs com cores ou textos se voltam a desenhar quando o aspeto ou a língua mudam", () => {
  const ficheiros = readdirSync(join(src, "app"), { recursive: true }).map(String).filter((f) => f.endsWith(".tsx"));
  for (const f of ficheiros) {
    const s = ler(join("app", f));
    if (/from '@\/theme'|lib\/i18n'/.test(s)) assert.match(s, /\n  useAparencia\(\);/, f);
    assert.doesNotMatch(s, /backgroundColor: '#FFFFFF'|backgroundColor: colors\.marca\b/, `${f}: fundo que não muda com o modo`);
  }
});

test("demonstração: o cabeçalho vai nos pedidos de cliente, nunca no backoffice nem nas notificações", () => {
  assert.deepEqual(cabecalhoDemo("/inbox"), {});
  mudarDemo({ userId: 7, label: "Essencial" });
  assert.deepEqual(cabecalhoDemo("/inbox?page=1"), { "X-View-As": "7" });
  for (const p of ["/backoffice/sandboxes", "backoffice/x", "/push/token"]) assert.deepEqual(cabecalhoDemo(p), {}, p);
  // Decidido antes de esperar pela sessão: um pedido começado na demonstração nunca corre como a conta de administração.
  assert.match(ler("lib/api.ts"), /const demo = cabecalhoDemo\(path\);[^\n]*\n\s*const token = await getToken\(\);[\s\S]*\.\.\.demo,/);
  assert.match(ler("lib/papel.ts"), /if \(certo \|\| demoAtual\(\)\) return;/);
  assert.match(ler("components/administracao.tsx"), /if \(desde !== epocaAtual\(\)\) return;[^\n]*\n\s*mudarDemo\(/);
});

test("entrar e sair da demonstração não mistura avaliações; sair da conta termina-a", () => {
  let avisos = 0; const parar = ouvirEcras(() => { avisos += 1; });
  guardarItens([{ id: 1 } as any]);
  mudarDemo({ userId: 7, label: "x" });
  assert.equal(itemEmCache(1), undefined);
  assert.equal(donoDosDados("user_a"), "user_a:demo-7");
  guardarItens([{ id: 2 } as any]);
  mudarDemo(null);
  assert.equal(itemEmCache(2), undefined);
  assert.equal(donoDosDados("user_a"), "user_a");
  mudarDemo({ userId: 7, label: "x" }); limparDadosDaConta();
  assert.equal(demoAtual(), null);
  assert.ok(avisos >= 4); parar();
});

test("a administração não vê os separadores de cliente; o Google mostra a escolha de conta", () => {
  assert.deepEqual([papelDe("super_admin"), papelDe("operator"), papelDe("customer"), papelDe(undefined)], ["administracao", "administracao", "cliente", "cliente"]);
  assert.match(ler("app/(app)/_layout.tsx"), /if \(admin\) \{[\s\S]*name="index"[\s\S]*name="bugs"[\s\S]*name="demonstracao"[\s\S]*name="social"/);
  assert.match(ler("app/(auth)/sign-in.tsx"), /oidcPrompt: 'select_account'/);
  assert.match(ler("app/(app)/settings.tsx"), /\{demo \? null : \(<>/);
});

test("rede pendurada: o cliente não fica preso a carregar; a língua dos posts segue a da app", () => {
  assert.match(ler("lib/papel.ts"), /setTimeout\(provisorio, ESPERA_MS\)/);
  assert.match(ler("app/(app)/social.tsx"), /const lingua = linguaDoPost \?\? linguaPorOmissao\(linguaAtual\(\)\);/);
});

test("iniciais da conta", () => {
  assert.deepEqual([iniciais("Ana Maria Martins"), iniciais("Ana"), iniciais(null, "loja@exemplo.pt"), iniciais()], ["AM", "A", "L", ""]);
});
