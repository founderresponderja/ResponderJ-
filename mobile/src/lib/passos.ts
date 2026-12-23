// Primeiros passos (maqueta 1C) e avaliação escrita à mão (2B). Sem dependências nativas, para os testes em Node.
export type PerfilNegocio = { id?: number; name?: string | null; type?: string | null; brandTone?: string | null; responseGuidelines?: string | null; keywords?: string[] | null; website?: string | null } | null;

const TONS = ['professional', 'friendly', 'casual', 'grateful', 'witty'];
/** Nomes antigos, em português (server/services/agency-client-logic.ts); o do registo é «profissional». */
const TONS_ANTIGOS: Record<string, string> = { amigavel: 'friendly', 'amigável': 'friendly', informal: 'casual' };
export function tomDe(guardado?: string | null): string {
  const v = String(guardado || '').trim().toLowerCase();
  return TONS.includes(v) ? v : TONS_ANTIGOS[v] ?? 'professional';
}

/** O nome e o tom «profissional» vêm do registo: só conta como «dito» o que a pessoa escolheu ou escreveu neste ecrã ou no site. */
export const perfilFeito = (p: PerfilNegocio) => !!(p && (p.type || p.responseGuidelines || TONS.includes(String(p.brandTone))));

/** Plataformas sem ligação direta, pela ordem do site. */
export const SEM_LIGACAO = ['tripadvisor', 'booking', 'thefork', 'airbnb', 'yelp', 'uber_eats', 'expedia'] as const;
/** Onde se escrevem avaliações à mão; a partir da quinta ficam em «Mais…». O Facebook só abre a ligação direta conta a conta. */
export const PLATAFORMAS_A_MAO = [...SEM_LIGACAO, 'facebook'] as const;
export const posicaoAMao = (p?: string) => (PLATAFORMAS_A_MAO as readonly string[]).indexOf(p ?? '');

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
