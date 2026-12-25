// Mensagens de erro na língua da app.
import { t } from './i18n-core';

/** Resposta de erro do servidor: a mensagem foi escrita para a pessoa e já vem na língua dela. */
export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** A frase que o servidor escreveu para a pessoa, venha em «message» ou em «error». Um código («google_api_failed») não é uma frase. */
export const fraseDoServidor = (corpo: unknown): string => {
  const { message, error } = (corpo ?? {}) as { message?: unknown; error?: unknown };
  return [message, error].find((m): m is string => typeof m === 'string' && m.includes(' ')) ?? '';
};

/**
 * O que mostrar no ecrã quando algo falha. Os erros que não vêm do servidor (telemóvel, rede, bibliotecas) trazem texto
 * técnico em inglês (22/12/2026: «Unable to get Firebase Messaging instance…» em Definições): mostra-se a alternativa.
 */
export const textoDoErro = (e: unknown, alternativa: string): string => (e instanceof ApiError && e.message ? e.message : alternativa);

/** A IA da Google está sem capacidade (o servidor responde 503): vale a pena pedir outra vez a mesma coisa. */
export const iaOcupada = (e: unknown): boolean => e instanceof ApiError && e.status === 503;

// As do Clerk vêm sempre em inglês.

const mensagens = (): Record<string, string> => ({
  form_identifier_not_found: t('Não há nenhuma conta com este email.', 'There is no account with this email.', 'No hay ninguna cuenta con este email.'),
  form_code_incorrect: t('O código não está certo. Confirme e tente outra vez.', 'The code is not right. Check it and try again.', 'El código no es correcto. Compruébelo e inténtelo de nuevo.'),
  verification_expired: t('O código expirou. Volte atrás e peça outro.', 'The code has expired. Go back and ask for another one.', 'El código ha caducado. Vuelva atrás y pida otro.'),
  verification_failed: t('Demasiadas tentativas com este código. Volte atrás e peça outro.', 'Too many attempts with this code. Go back and ask for another one.', 'Demasiados intentos con este código. Vuelva atrás y pida otro.'),
  form_password_incorrect: t('A palavra-passe não está certa.', 'The password is not right.', 'La contraseña no es correcta.'),
  form_password_pwned: t('Esta palavra-passe apareceu numa fuga de dados. Escolha outra.', 'This password appeared in a data breach. Choose another one.', 'Esta contraseña apareció en una filtración de datos. Elija otra.'),
  form_password_length_too_short: t('A palavra-passe é demasiado curta.', 'The password is too short.', 'La contraseña es demasiado corta.'),
  form_identifier_exists: t('Já existe uma conta com este email.', 'An account with this email already exists.', 'Ya existe una cuenta con este email.'),
  form_param_format_invalid: t('O email não parece válido.', 'The email does not look valid.', 'El email no parece válido.'),
  form_password_or_identifier_incorrect: t('O email ou a palavra-passe não estão certos.', 'The email or the password is not right.', 'El email o la contraseña no son correctos.'),
  user_locked: t('A conta ficou bloqueada por demasiadas tentativas. Tente mais tarde.', 'The account is locked after too many attempts. Try again later.', 'La cuenta quedó bloqueada por demasiados intentos. Inténtelo más tarde.'),
  too_many_requests: t('Demasiadas tentativas. Espere um pouco e tente outra vez.', 'Too many attempts. Wait a little and try again.', 'Demasiados intentos. Espere un poco e inténtelo de nuevo.'),
});

export function errorCode(error: unknown): string | undefined {
  const e = error as { code?: string; errors?: { code?: string }[] } | null;
  return e?.errors?.[0]?.code || e?.code;
}

export function mensagemDeErro(error: unknown): string {
  const code = errorCode(error);
  const m = mensagens();
  if (code && m[code]) return m[code];
  return t('Não foi possível continuar. Tente outra vez.', 'Could not continue. Please try again.', 'No se pudo continuar. Inténtelo de nuevo.');
}
