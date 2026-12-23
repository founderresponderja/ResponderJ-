// Primeiros passos (maqueta 1C) e avaliação escrita à mão (2B). Sem dependências nativas, para os testes em Node.
export type PerfilNegocio = { id?: number; name?: string | null; type?: string | null; brandTone?: string | null; responseGuidelines?: string | null; keywords?: string[] | null; website?: string | null } | null;

/** O nome vem preenchido do registo: só conta como «dito» quando a pessoa escolheu o tipo ou escreveu instruções. */
export const perfilFeito = (p: PerfilNegocio) => !!(p && (p.type || p.responseGuidelines));

/** Plataformas onde se escrevem avaliações à mão; as três últimas ficam em «Mais…». */
export const PLATAFORMAS_A_MAO = ['tripadvisor', 'booking', 'thefork', 'airbnb', 'yelp', 'uber_eats', 'expedia'] as const;

const dois = (n: number) => String(n).padStart(2, '0');
export const dataParaCampo = (d: Date) => `${dois(d.getDate())}/${dois(d.getMonth() + 1)}/${d.getFullYear()}`;
/** «21/12/2026» → «2026-12-21». Nulo se não existir (31/02) ou se for no futuro. */
export function dataDoCampo(texto: string, hoje = new Date()): string | null {
  const m = /^\s*(\d{1,2})[/.\-\s](\d{1,2})[/.\-\s](\d{4})\s*$/.exec(texto);
  if (!m) return null;
  const [dia, mes, ano] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(ano, mes - 1, dia);
  if (d.getFullYear() !== ano || d.getMonth() !== mes - 1 || d.getDate() !== dia || ano < 2000 || d.getTime() > hoje.getTime()) return null;
  return `${ano}-${dois(mes)}-${dois(dia)}`;
}
