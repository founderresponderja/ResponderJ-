/**
 * Ecrãs de login e registo do Clerk em português europeu.
 *
 * Sem `localization`, o Clerk mostrava tudo em inglês («Continue with Google», «Email address»)
 * no site em português. O pacote oficial pt-PT ainda traz algumas expressões do Brasil
 * («Registre-se», «fazer login», «você»): ficam corrigidas aqui.
 */
import { ptPT, enGB, esES } from '@clerk/localizations';
import type { Language } from '../utils/translations';

type Dict = { [k: string]: any };

const deepMerge = (base: Dict, extra: Dict): Dict => {
  const out: Dict = { ...base };
  for (const [k, v] of Object.entries(extra)) {
    out[k] = v && typeof v === 'object' && !Array.isArray(v) && base[k] && typeof base[k] === 'object'
      ? deepMerge(base[k], v)
      : v;
  }
  return out;
};

const fixes: Dict = {
  signIn: {
    start: { actionLink: 'Criar conta', actionText: 'Ainda não tem conta?' },
    alternativeMethods: { blockButton__password: 'Entrar com palavra-passe' },
    emailLink: { verified: { title: 'Sessão iniciada' } },
    forgotPasswordAlternativeMethods: { label__alternativeMethods: 'Ou entre com outro método.' },
    noAvailableMethods: {
      title: 'Não foi possível entrar',
      message: 'Não foi possível entrar. Não há nenhum método de autenticação disponível.',
    },
  },
  signUp: {
    start: { actionLink: 'Entrar', actionText: 'Já tem conta?' },
    legalConsent: { continue: { subtitle: 'Ao continuar, aceita os termos acima.' } },
  },
  unstable__errors: {
    captcha_invalid: 'Não foi possível criar a conta porque a verificação de segurança falhou. Atualize a página e tente de novo, ou contacte o suporte.',
    captcha_unavailable: 'Não foi possível criar a conta porque a verificação anti-robô falhou. Atualize a página e tente de novo, ou contacte o suporte.',
    form_password_pwned__sign_in: 'Esta palavra-passe apareceu numa fuga de dados e não pode ser usada para entrar. Escolha outra.',
    identification_deletion_failed: 'Não pode apagar a sua última identificação.',
    not_allowed_access: "Este email ou número de telefone não é aceite para registo. Pode dever-se ao uso de '+', '=', '#' ou '.' no email, a um domínio de email temporário ou a uma exclusão explícita.",
    zxcvbn: {
      suggestions: {
        associatedYears: 'Evite anos ligados a si.',
        dates: 'Evite datas e anos ligados a si.',
        noNeed: 'Pode criar palavras-passe fortes sem símbolos, números ou maiúsculas.',
      },
    },
  },
};

export const clerkLocalization = deepMerge(ptPT as Dict, fixes) as typeof ptPT;

/**
 * Espanhol por «usted», como o resto da app (#157). O pacote oficial es-ES mistura «tú» e
 * «usted»: os textos dos ecrãs de entrar e criar conta que usavam «tú» ficam aqui.
 */
const fixesEs: Dict = {
  signIn: {
    alternativeMethods: {
      actionLink: 'Obtener ayuda',
      actionText: '¿No tiene ninguno de estos?',
      blockButton__backupCode: 'Use un código de respaldo',
      blockButton__password: 'Entre con su contraseña',
      blockButton__totp: 'Use su aplicación de autenticación',
      getHelp: { title: 'Obtener ayuda' },
      subtitle: '¿Tiene problemas? Puede usar cualquiera de estos métodos para iniciar sesión.',
      title: 'Use otro método',
    },
    backupCodeMfa: { title: 'Introduzca un código de seguridad' },
    emailLink: {
      loading: { subtitle: 'Será redirigido en breve' },
      verified: { subtitle: 'Será redirigido en breve' },
    },
    emailLinkMfa: {
      formSubtitle: 'Utilice el enlace de verificación enviado a su correo electrónico',
      resendButton: '¿No recibió el enlace? Reenviar',
      title: 'Revise su correo electrónico',
    },
    forgotPassword: {
      resendButton: '¿No recibió un código? Reenviar',
      subtitle: 'para restablecer su contraseña',
      subtitle_email: 'Primero, introduzca el código enviado a su correo electrónico',
      subtitle_phone: 'Primero, introduzca el código enviado a su teléfono',
    },
    forgotPasswordAlternativeMethods: {
      blockButton__resetPassword: 'Restablecer su contraseña',
      label__alternativeMethods: 'O inicie sesión con otro método',
      title: '¿Ha olvidado su contraseña?',
    },
    newDeviceVerificationNotice: 'Está iniciando sesión desde un dispositivo nuevo. Pedimos una verificación para mantener su cuenta segura.',
    noAvailableMethods: { title: 'No se puede iniciar sesión' },
    password: { actionLink: 'Use otro método' },
    passwordPwned: { title: 'Su contraseña ha sido comprometida' },
    phoneCode: { title: 'Revise su teléfono' },
    phoneCodeMfa: {
      subtitle: 'Introduzca el código enviado a su teléfono para continuar.',
      title: 'Revise su teléfono',
    },
    resetPassword: {
      formButtonPrimary: 'Restablecer contraseña',
      successMessage: 'Su contraseña se ha cambiado correctamente. Iniciando sesión, espere un momento.',
    },
    resetPasswordMfa: { detailsLabel: 'Necesitamos verificar su identidad antes de restablecer su contraseña.' },
    start: {
      actionText: '¿No tiene cuenta?',
      actionText__join_waitlist: '¿Le gustaría unirse a la lista de espera?',
    },
    totpMfa: { subtitle: 'Introduzca el código que le enviamos a su dispositivo' },
    web3Solana: { subtitle: 'Seleccione una cartera abajo para iniciar sesión' },
  },
  signUp: {
    emailLink: {
      clientMismatch: { subtitle: 'Parece que no está usando el dispositivo correcto para verificar su cuenta.' },
      title: 'Verifique su correo electrónico',
    },
    legalConsent: {
      continue: {
        subtitle: 'Al continuar, acepta las condiciones mencionadas.',
        title: 'Acepte nuestros términos y políticas para continuar',
      },
    },
    restrictedAccess: {
      actionLink: 'Contáctenos para más información',
      actionText: '¿Tiene problemas? Obtenga ayuda',
      blockButton__joinWaitlist: 'Unirse a la lista de espera',
      subtitleWaitlist: 'Se ha unido a la lista de espera. Nos pondremos en contacto con usted pronto.',
    },
    start: {
      actionText: '¿Ya tiene una cuenta?',
      title: 'Cree su cuenta',
      titleCombined: 'Cree su cuenta',
    },
    web3Solana: { subtitle: 'Seleccione una cartera abajo para registrarse' },
  },
  unstable__errors: {
    form_password_or_identifier_incorrect: 'La contraseña o el correo electrónico no son correctos. Inténtelo de nuevo o use otro método.',
    form_password_not_strong_enough: 'Su contraseña no es lo suficientemente segura.',
    form_password_pwned: 'Su contraseña ha aparecido en una filtración de datos.',
    form_password_size_in_bytes_exceeded: 'Su contraseña supera el número máximo de bytes permitido. Acórtela o quite algunos caracteres especiales.',
    form_username_needs_non_number_char: 'Su nombre de usuario debe contener al menos un carácter no numérico.',
    identification_deletion_failed: 'No puede eliminar su última identificación.',
    not_allowed_access: "Este correo electrónico o número de teléfono no está permitido para registrarse. Puede deberse al uso de '+', '=', '#' o '.' en el correo electrónico, a un dominio de correo temporal o a una exclusión explícita. Si cree que es un error, contacte con el soporte.",
    organization_domain_blocked: 'Este dominio está bloqueado. Use otro.',
    organization_domain_common: 'Este es un dominio común. Use otro.',
    organization_membership_quota_exceeded: 'Ha alcanzado el límite de miembros de la organización, incluidas las invitaciones pendientes.',
    passwordComplexity: { sentencePrefix: 'Su contraseña debe contener:' },
    session_exists: 'Ya ha iniciado sesión',
    web3_signature_request_rejected: 'Ha rechazado la solicitud de firma. Inténtelo de nuevo para continuar.',
    web3_solana_signature_generation_failed: 'Se produjo un error al generar la firma. Inténtelo de nuevo para continuar.',
  },
  formFieldAction__forgotPassword: '¿Ha olvidado su contraseña?',
  signInEnterPasswordTitle: 'Introduzca su contraseña',
};

export const clerkLocalizationEs = deepMerge(esES as Dict, fixesEs) as typeof esES;

/** Textos do Clerk na língua escolhida na app (PT por omissão). */
export function clerkLocalizationFor(lang: Language) {
  // Inglês do Reino Unido, como as datas da app (localeOf: en-GB).
  return lang === 'en' ? enGB : lang === 'es' ? clerkLocalizationEs : clerkLocalization;
}
