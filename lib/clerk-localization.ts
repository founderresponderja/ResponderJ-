/**
 * Ecrãs de login e registo do Clerk em português europeu.
 *
 * Sem `localization`, o Clerk mostrava tudo em inglês («Continue with Google», «Email address»)
 * no site em português. O pacote oficial pt-PT ainda traz algumas expressões do Brasil
 * («Registre-se», «fazer login», «você»): ficam corrigidas aqui.
 */
import { ptPT } from '@clerk/localizations';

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
