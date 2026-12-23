// Nomes dos planos iguais aos do site (shared/plans.ts → label).
export const NOME_PLANO: Record<string, string> = {
  trial: 'Gratuito',
  starter: 'Essencial',
  pro: 'Profissional',
  agency: 'Agência',
};
export const nomePlano = (id?: string | null) => NOME_PLANO[String(id || '')] || String(id || '');

/** Contas de administração (operador e super administrador): não têm plano nem respostas do mês. */
export const semPlano = (papel?: string | null) => !!papel && papel !== 'customer';
