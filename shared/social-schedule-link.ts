// Link do email do lembrete do calendário do Social: /?social=calendario abre Redes sociais → Calendário.
// Lido uma vez ao abrir (MainApp abre o separador, SocialPage abre a secção) e depois tirado do endereço.
export const SOCIAL_CALENDAR_PARAM = "social";
export const SOCIAL_CALENDAR_VALUE = "calendario";

let pedido: boolean | null = null;
/** true se a app abriu com ?social=calendario. Tira o parâmetro do endereço na primeira leitura. */
export function abrirCalendarioPedido(): boolean {
  if (pedido !== null) return pedido;
  if (typeof window === "undefined") return false;
  const q = new URLSearchParams(window.location.search);
  pedido = q.get(SOCIAL_CALENDAR_PARAM) === SOCIAL_CALENDAR_VALUE;
  if (pedido) {
    q.delete(SOCIAL_CALENDAR_PARAM);
    const rest = q.toString();
    window.history.replaceState({}, "", `${window.location.pathname}${rest ? `?${rest}` : ""}`);
  }
  return pedido;
}
/** Depois de o calendário abrir: voltar a Redes sociais mais tarde abre «Criar posts», como sempre. */
export function esquecerPedido(): void { pedido = false; }
