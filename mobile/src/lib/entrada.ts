// O que falta para entrar, conforme o que o Clerk responde depois de cada passo.
// Sem React Native, para se testar fora do telemóvel (tests/app-entrada.test.ts).
import { errorCode, mensagemDeErro } from './errors';
import { t } from './i18n-core';

/** codigoEmail: telemóvel novo, o Clerk confirma com um código por email. codigoApp: verificação em dois passos. site: algo que a app não sabe pedir. */
export type Falta = 'nada' | 'codigoEmail' | 'codigoApp' | 'site';

export function oQueFalta(estado: string | null | undefined, fatores: { strategy: string }[] = []): Falta {
  if (estado === 'complete') return 'nada';
  if (estado !== 'needs_second_factor' && estado !== 'needs_client_trust') return 'site';
  const tem = (forma: string) => fatores.some((f) => f.strategy === forma);
  if (tem('totp') || tem('backup_code')) return 'codigoApp';
  return tem('email_code') ? 'codigoEmail' : 'site';
}

/** Os códigos copiam-se muitas vezes com espaços («123 456»). */
export const limparCodigo = (codigo: string) => codigo.replace(/\s/g, '');

/** A aplicação de autenticação dá 6 algarismos; tudo o resto é um código de reserva. */
export const eCodigoDeReserva = (codigo: string) => !/^\d{6}$/.test(codigo);

/** Erros ao entrar com palavra-passe: quando ela não serve, diz a outra forma de entrar. */
export function mensagemDePalavraPasse(error: unknown): string {
  const code = errorCode(error);
  if (code === 'form_password_pwned' || code === 'form_password_compromised') {
    return t('Esta palavra-passe apareceu numa fuga de dados. Entre com um código por email.', 'This password appeared in a data breach. Sign in with a code by email.', 'Esta contraseña apareció en una filtración de datos. Entre con un código por email.');
  }
  // Quem criou a conta com o Google não tem palavra-passe.
  if (code === 'strategy_for_user_invalid') {
    return t('Esta conta não tem palavra-passe. Entre com um código por email.', 'This account has no password. Sign in with a code by email.', 'Esta cuenta no tiene contraseña. Entre con un código por email.');
  }
  return mensagemDeErro(error);
}
