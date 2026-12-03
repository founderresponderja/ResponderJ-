// Nomes dos planos iguais aos do site (shared/plans.ts → label).
export const NOME_PLANO: Record<string, string> = {
  trial: 'Experimental',
  starter: 'Essencial',
  pro: 'Profissional',
  agency: 'Agência',
};
export const nomePlano = (id?: string | null) => NOME_PLANO[String(id || '')] || String(id || '');
