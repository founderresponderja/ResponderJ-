// Quando é que o TextoErro tem de pedir ao leitor de ecrã que leia a mensagem.
// Sem React Native, para se testar fora do telemóvel.
//
// - iPhone: o VoiceOver não lê sozinho mudanças de texto, por isso anuncia-se sempre que o erro
//   aparece, muda ou é mostrado outra vez (vez nova).
// - Android: a accessibilityLiveRegion já lê quando o texto aparece ou muda; se também se
//   anunciasse, o TalkBack lia duas vezes. Só falta o caso do MESMO texto mostrado outra vez,
//   que a liveRegion ignora (o texto não mudou).
export type ErroMostrado = { texto: string; vez: number };

export function anunciarAgora(anterior: ErroMostrado | null, atual: ErroMostrado, sistema: string): boolean {
  if (sistema === 'ios') return !anterior || anterior.texto !== atual.texto || anterior.vez !== atual.vez;
  return !!anterior && anterior.texto === atual.texto && anterior.vez !== atual.vez;
}
