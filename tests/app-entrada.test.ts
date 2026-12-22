// Entrada na app do telemóvel (guião 1.4, aprovado a 22/12/2026): também com palavra-passe e com segundo passo;
// no iPhone sem Google; Termos e Política de privacidade abrem no site.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { eCodigoDeReserva, limparCodigo, mensagemDePalavraPasse, oQueFalta } from "../mobile/src/lib/entrada.ts";

const ecra = readFileSync(new URL("../mobile/src/app/(auth)/sign-in.tsx", import.meta.url), "utf8");

test("o que falta para entrar, conforme a resposta do Clerk", () => {
  const f = (...formas: string[]) => formas.map((strategy) => ({ strategy }));
  assert.equal(oQueFalta("complete"), "nada");
  // Telemóvel novo: palavra-passe certa e um código por email.
  assert.equal(oQueFalta("needs_client_trust", f("email_code")), "codigoEmail");
  // Verificação em dois passos ligada: a aplicação de autenticação, mesmo que também haja email.
  assert.equal(oQueFalta("needs_second_factor", f("email_code", "totp", "backup_code")), "codigoApp");
  assert.equal(oQueFalta("needs_second_factor", f("email_code")), "codigoEmail");
  for (const [estado, fatores] of [["needs_second_factor", f("phone_code")], ["needs_client_trust", []], ["needs_new_password", f("email_code")], [null, []]] as const) {
    assert.equal(oQueFalta(estado, [...fatores]), "site", String(estado));
  }
});

test("código da aplicação (6 algarismos, com ou sem espaços) ou código de reserva", () => {
  assert.equal(limparCodigo(" 123 456 "), "123456");
  assert.equal(eCodigoDeReserva("123456"), false);
  for (const c of ["ab12cd34", "12345678", "12345"]) assert.equal(eCodigoDeReserva(c), true, c);
});

test("quando a palavra-passe não serve, a mensagem diz como entrar", () => {
  const diz = (code: string) => mensagemDePalavraPasse({ errors: [{ code }] });
  assert.equal(diz("form_password_incorrect"), "A palavra-passe não está certa.");
  assert.equal(diz("form_identifier_not_found"), "Não há nenhuma conta com este email.");
  assert.match(diz("strategy_for_user_invalid"), /não tem palavra-passe\. Entre com um código por email/);
  for (const c of ["form_password_pwned", "form_password_compromised"]) assert.match(diz(c), /fuga de dados\. Entre com um código por email/);
  assert.match(diz("user_locked"), /bloqueada por demasiadas tentativas/);
  // Não há botão de reenviar: as mensagens não o prometem.
  for (const c of ["verification_expired", "verification_failed"]) assert.match(diz(c), /Volte atrás e peça outro\.$/);
});

test("ecrã de entrada: palavra-passe para todos, Google só fora do iPhone, e os textos legais abrem", () => {
  assert.match(ecra, /const COM_GOOGLE = Platform\.OS !== 'ios';/);
  assert.equal(ecra.match(/Continuar com Google/g)?.length, 1);
  assert.match(ecra, /\{COM_GOOGLE && <Botao titulo=\{t\('Continuar com Google'/);
  assert.match(ecra, /disabled=\{aCarregar\} onPress=\{\(\) => irPara\('palavraPasse'\)\}[^>]*>\s*<Text[^>]*textDecorationLine: 'underline'[^>]*>\{t\('Entrar com palavra-passe'/);
  // A palavra-passe não fica guardada ao mudar de passo.
  assert.match(ecra, /const irPara = [^}]*setPalavraPasse\(''\)/);
  for (const [pagina, texto] of [["terms", "Termos"], ["privacy", "Política de privacidade"]]) {
    assert.match(ecra, new RegExp(`accessibilityRole="link" onPress=\\{\\(\\) => abrirNoSite\\('${pagina}'\\)\\}[^>]*>\\{t\\('${texto}'`));
  }
});

test("a sessão abre-se sempre a ver se a conta ficou por completar; o leitor de ecrã lê cada passo novo", () => {
  // O Clerk dá a sessão como «pendente» (ex.: palavra-passe de uma fuga de dados por mudar) sem erro: o ecrã ficava parado, sem aviso.
  assert.match(ecra, /porCompletar = !!session\?\.currentTask/);
  assert.match(ecra, /if \(!porCompletar\) return;\s*await signOut\(\);\s*irPara\('email'\);\s*setErro\(/);
  for (const abre of ["signIn.finalize(opcoes)", "signUp.finalize(opcoes)", "setActive({ session: createdSessionId, ...opcoes })"]) assert.ok(ecra.includes(`abrirSessao((opcoes) => ${abre})`), abre);
  assert.equal(ecra.match(/\.finalize\(|setActive\(/g)?.length, 3, "nenhuma sessão se abre por outro caminho");
  assert.match(ecra, /if \(explicacao\) AccessibilityInfo\.announceForAccessibility\(explicacao\);\s*\}, \[explicacao\]\);/);
});
