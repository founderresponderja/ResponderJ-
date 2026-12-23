// Avisa os ecrãs abertos de que algo que vale para a app toda mudou (aspeto, língua, conta de demonstração).
// Sem React Native, para se testar fora do telemóvel.
let versao = 0;
const ouvintes = new Set<() => void>();
export const versaoDosEcras = () => versao;
export function ouvirEcras(f: () => void): () => void {
  ouvintes.add(f);
  return () => { ouvintes.delete(f); };
}
export function redesenharEcras(): void {
  versao += 1;
  ouvintes.forEach((f) => f());
}
