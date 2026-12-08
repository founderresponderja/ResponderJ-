/**
 * Mensagens de erro do servidor em PT, EN e ES.
 *
 * O servidor escreve as mensagens em português (o texto é a chave). O middleware
 * `localizeErrors` (server/i18n/localize.ts) traduz o campo `message` (e `error`, quando é
 * uma frase) das respostas de erro para a língua de quem pediu:
 *   1. cabeçalho `X-RJ-Lang` (o site e a app enviam a língua escolhida), senão
 *   2. `Accept-Language` do browser ou do telemóvel, senão
 *   3. português.
 * Uma mensagem que não esteja aqui segue em português (tests/server-messages-i18n.test.ts
 * garante que as das áreas de pagamentos, plataformas e IA estão todas).
 */

export type MsgLang = "pt" | "en" | "es";

/** PT (chave) -> [EN, ES]. */
export const MESSAGES: Record<string, [string, string]> = {
  // Sessão e pedidos
  "Inicie sessão para continuar.": ["Sign in to continue.", "Inicie sesión para continuar."],
  "Sessão expirada ou inválida.": ["Your session has expired. Please sign in again.", "Su sesión ha caducado. Vuelva a iniciar sesión."],
  "Pedido de origem não autorizada": ["Request from an unauthorised site.", "Solicitud desde un sitio no autorizado."],
  "Pedido inválido.": ["Invalid request.", "Solicitud no válida."],
  "O pedido é demasiado grande.": ["The request is too large.", "La solicitud es demasiado grande."],
  "Conta não encontrada.": ["Account not found.", "Cuenta no encontrada."],
  "Negócio não encontrado.": ["Business not found.", "Negocio no encontrado."],
  "Crie primeiro o perfil do negócio.": ["Create the business profile first.", "Cree primero el perfil del negocio."],
  "Serviço a arrancar. Tente de novo dentro de alguns segundos.": ["The service is starting. Please try again in a few seconds.", "El servicio se está iniciando. Inténtelo de nuevo en unos segundos."],
  "A Sofia não está disponível neste momento. Tente outra vez daqui a pouco.": ["Sofia is not available right now. Please try again shortly.", "Sofia no está disponible en este momento. Inténtelo de nuevo en un rato."],
  "Ocorreu um erro. Tente outra vez.": ["Something went wrong. Please try again.", "Se ha producido un error. Inténtelo de nuevo."],
  "Demasiados pedidos seguidos. Aguarde um minuto.": ["Too many requests in a row. Please wait a minute.", "Demasiadas solicitudes seguidas. Espere un minuto."],
  "Token inválido.": ["Invalid token.", "Token no válido."],

  // Pagamentos
  "Os pagamentos não estão disponíveis neste momento. Contacte o suporte.": ["Payments are not available right now. Please contact support.", "Los pagos no están disponibles en este momento. Contacte con el soporte."],
  "Ainda não tem subscrição. Escolha um plano primeiro.": ["You don't have a subscription yet. Choose a plan first.", "Aún no tiene suscripción. Elija un plan primero."],
  "Não foi possível abrir a gestão da subscrição.": ["Could not open subscription management.", "No se pudo abrir la gestión de la suscripción."],
  "Falta o email para abrir o pagamento.": ["An email is needed to open the payment.", "Falta el email para abrir el pago."],
  "Plano inválido para checkout.": ["This plan can't be bought.", "Este plan no se puede contratar."],
  "O plano anual ainda não está disponível.": ["The yearly plan is not available yet.", "El plan anual aún no está disponible."],
  "Não foi possível abrir o pagamento. Tente outra vez.": ["Could not open the payment. Please try again.", "No se pudo abrir el pago. Inténtelo de nuevo."],
  "Não foi possível carregar a subscrição.": ["Could not load the subscription.", "No se pudo cargar la suscripción."],
  "Não tem créditos suficientes.": ["You don't have enough credits.", "No tiene créditos suficientes."],

  // Plataformas
  "Plataforma inválida.": ["Invalid platform.", "Plataforma no válida."],
  "Plataforma não suportada.": ["Platform not supported.", "Plataforma no compatible."],
  "Chegou ao limite de plataformas do seu plano.": ["You've reached your plan's platform limit.", "Ha alcanzado el límite de plataformas de su plan."],
  "A ligação direta a esta plataforma ainda não está disponível. Pode adicionar as avaliações à mão na Caixa de entrada.": ["Direct connection to this platform isn't available yet. You can add the reviews by hand in the Inbox.", "La conexión directa con esta plataforma aún no está disponible. Puede añadir las reseñas a mano en la Bandeja."],
  "Página em falta.": ["Page missing.", "Falta la página."],
  "Não há nenhuma ligação do Facebook à espera de página.": ["There is no Facebook connection waiting for a page.", "No hay ninguna conexión de Facebook esperando una página."],
  "Essa página já não está disponível nesta conta do Facebook.": ["That page is no longer available in this Facebook account.", "Esa página ya no está disponible en esta cuenta de Facebook."],
  "Não foi possível ligar a página. Volte a ligar o Facebook.": ["Could not connect the page. Please connect Facebook again.", "No se pudo conectar la página. Vuelva a conectar Facebook."],
  "Nenhuma ligação Google ativa encontrada.": ["No active Google connection found.", "No se encontró ninguna conexión de Google activa."],
  "O Facebook não está ligado a este negócio.": ["Facebook is not connected to this business.", "Facebook no está conectado a este negocio."],
  "O Google não está ligado a este negócio.": ["Google is not connected to this business.", "Google no está conectado a este negocio."],

  // Avaliações e respostas
  "Avaliação não encontrada.": ["Review not found.", "Reseña no encontrada."],
  "Avaliação inválida.": ["Invalid review.", "Reseña no válida."],
  "Falta o texto da avaliação.": ["The review text is missing.", "Falta el texto de la reseña."],
  "O texto da avaliação tem mais de 5000 caracteres.": ["The review text is longer than 5000 characters.", "El texto de la reseña tiene más de 5000 caracteres."],
  "O texto da resposta tem mais de 5000 caracteres.": ["The reply text is longer than 5000 characters.", "El texto de la respuesta tiene más de 5000 caracteres."],
  "A classificação tem de ser de 1 a 5 estrelas.": ["The rating must be 1 to 5 stars.", "La valoración debe ser de 1 a 5 estrellas."],
  "A data da avaliação é inválida.": ["The review date is invalid.", "La fecha de la reseña no es válida."],
  "A data da resposta é inválida.": ["The reply date is invalid.", "La fecha de la respuesta no es válida."],
  "Resposta não encontrada.": ["Reply not found.", "Respuesta no encontrada."],
  "Falta o texto da resposta.": ["The reply text is missing.", "Falta el texto de la respuesta."],
  "Aprove a resposta antes de a publicar.": ["Approve the reply before posting it.", "Apruebe la respuesta antes de publicarla."],
  "A resposta ainda não foi aprovada.": ["The reply hasn't been approved yet.", "La respuesta aún no se ha aprobado."],
  "A resposta já foi publicada.": ["The reply has already been posted.", "La respuesta ya se ha publicado."],
  "A resposta não está publicada.": ["The reply isn't posted.", "La respuesta no está publicada."],
  "Esta resposta já não pode ser aprovada.": ["This reply can no longer be approved.", "Esta respuesta ya no se puede aprobar."],
  "Não foi possível carregar a caixa de entrada.": ["Could not load the inbox.", "No se pudo cargar la bandeja."],
  "Não foi possível sincronizar. Tente outra vez.": ["Could not sync. Please try again.", "No se pudo sincronizar. Inténtelo de nuevo."],
  "Não foi possível adicionar a avaliação.": ["Could not add the review.", "No se pudo añadir la reseña."],
  "Não foi possível retirar a resposta.": ["Could not remove the reply.", "No se pudo retirar la respuesta."],
  "Não foi possível carregar o histórico.": ["Could not load the history.", "No se pudo cargar el historial."],
  "Não foi possível carregar as respostas pendentes.": ["Could not load the pending replies.", "No se pudieron cargar las respuestas pendientes."],
  "Não foi possível guardar a resposta.": ["Could not save the reply.", "No se pudo guardar la respuesta."],
  "Não foi possível aprovar a resposta.": ["Could not approve the reply.", "No se pudo aprobar la respuesta."],
  "Não foi possível publicar a resposta.": ["Could not post the reply.", "No se pudo publicar la respuesta."],
  "Não foi possível publicar no Facebook. Tente outra vez.": ["Could not post on Facebook. Please try again.", "No se pudo publicar en Facebook. Inténtelo de nuevo."],
  "Não foi possível publicar no Google. Tente outra vez.": ["Could not post on Google. Please try again.", "No se pudo publicar en Google. Inténtelo de nuevo."],
  "Não foi possível publicar no Google. Volte a ligar o Google em Plataformas e tente outra vez.": ["Could not post on Google. Connect Google again in Platforms and try again.", "No se pudo publicar en Google. Vuelva a conectar Google en Plataformas e inténtelo de nuevo."],
  "Não foi possível retirar a resposta do Facebook. Tente outra vez.": ["Could not remove the reply from Facebook. Please try again.", "No se pudo retirar la respuesta de Facebook. Inténtelo de nuevo."],
  "Não foi possível retirar a resposta do Google. Tente outra vez.": ["Could not remove the reply from Google. Please try again.", "No se pudo retirar la respuesta de Google. Inténtelo de nuevo."],
  "Não foi possível encontrar a resposta publicada no Facebook.": ["Could not find the reply posted on Facebook.", "No se encontró la respuesta publicada en Facebook."],
  "Esta avaliação foi adicionada à mão: publique a resposta na própria plataforma.": ["This review was added by hand: post the reply on the platform itself.", "Esta reseña se añadió a mano: publique la respuesta en la propia plataforma."],
  "Esta avaliação foi adicionada à mão: retire a resposta na própria plataforma.": ["This review was added by hand: remove the reply on the platform itself.", "Esta reseña se añadió a mano: retire la respuesta en la propia plataforma."],
  "Esta plataforma ainda não permite publicar daqui. Copie a resposta e publique na própria plataforma.": ["This platform doesn't allow posting from here yet. Copy the reply and post it on the platform itself.", "Esta plataforma aún no permite publicar desde aquí. Copie la respuesta y publíquela en la propia plataforma."],
  "Esta plataforma não permite publicar daqui. Copie a resposta, publique-a na plataforma e marque como publicada.": ["This platform doesn't allow posting from here. Copy the reply, post it on the platform and mark it as posted.", "Esta plataforma no permite publicar desde aquí. Copie la respuesta, publíquela en la plataforma y márquela como publicada."],
  "Esta plataforma não permite cancelar a publicação daqui.": ["This platform doesn't allow removing the reply from here.", "Esta plataforma no permite retirar la respuesta desde aquí."],

  // IA (respostas, Redes sociais, Visibilidade na IA)
  "Não foi possível gerar as respostas. Tente outra vez.": ["Could not generate the replies. Please try again.", "No se pudieron generar las respuestas. Inténtelo de nuevo."],
  "Não foi possível gerar agora. Tente outra vez.": ["Could not generate right now. Please try again.", "No se pudo generar ahora. Inténtelo de nuevo."],
  "A IA demorou demasiado. Tente outra vez.": ["The AI took too long. Please try again.", "La IA ha tardado demasiado. Inténtelo de nuevo."],
  "A IA não devolveu um resultado válido. Tente outra vez.": ["The AI didn't return a valid result. Please try again.", "La IA no ha devuelto un resultado válido. Inténtelo de nuevo."],
  "A IA não devolveu imagem. Tente outra descrição.": ["The AI didn't return an image. Try another description.", "La IA no ha devuelto ninguna imagen. Pruebe otra descripción."],
  "A tradução veio vazia. Tente outra vez.": ["The translation came back empty. Please try again.", "La traducción ha llegado vacía. Inténtelo de nuevo."],
  "Chegou ao limite de gerações do seu plano este mês.": ["You've reached your plan's generation limit for this month.", "Ha alcanzado el límite de generaciones de su plan este mes."],
  "Só avaliações de 4 ou 5 estrelas, com texto, podem passar a post.": ["Only 4 or 5-star reviews with text can become a post.", "Solo las reseñas de 4 o 5 estrellas con texto pueden convertirse en post."],
  "Escolha pelo menos uma rede válida.": ["Choose at least one valid network.", "Elija al menos una red válida."],
  "Escreva a ideia do post (pelo menos 3 caracteres).": ["Write the post idea (at least 3 characters).", "Escriba la idea del post (al menos 3 caracteres)."],
  // Reclamações (08/12/2026)
  "Não foi possível criar o endereço. Tente novamente.": ["Could not create the address. Please try again.", "No se pudo crear la dirección. Inténtelo de nuevo."],
  "Estabelecimento inválido.": ["Invalid business.", "Establecimiento no válido."],
  "Reclamação não encontrada.": ["Complaint not found.", "Reclamación no encontrada."],
  "Estado inválido.": ["Invalid status.", "Estado no válido."],
  "A resposta pode ter no máximo 10 000 caracteres.": ["The reply can have at most 10,000 characters.", "La respuesta puede tener como máximo 10 000 caracteres."],
  "Email do consumidor inválido.": ["Invalid consumer email.", "Email del consumidor no válido."],
  "Data de envio inválida.": ["Invalid sending date.", "Fecha de envío no válida."],
  "Já enviámos um teste há pouco. Espere 2 minutos antes de pedir outro.": ["We sent a test a moment ago. Wait 2 minutes before asking for another.", "Enviamos una prueba hace poco. Espere 2 minutos antes de pedir otra."],
  "Não foi possível enviar o email de teste. Tente outra vez.": ["Could not send the test email. Please try again.", "No se pudo enviar el email de prueba. Inténtelo de nuevo."],
  "Não foi possível ler os dados agora. Pode preenchê-los à mão.": ["Could not read the details now. You can fill them in by hand.", "No se pudieron leer los datos ahora. Puede rellenarlos a mano."],
  "Escreva a resposta antes de a enviar.": ["Write the reply before sending it.", "Escriba la respuesta antes de enviarla."],
  "Substitua [nome do responsável] pelo seu nome antes de enviar.": ["Replace [nome do responsável] with your name before sending.", "Sustituya [nome do responsável] por su nombre antes de enviar."],
  "Esta resposta já foi enviada.": ["This reply has already been sent.", "Esta respuesta ya se ha enviado."],
  "Não foi possível enviar a resposta. Tente outra vez.": ["Could not send the reply. Please try again.", "No se pudo enviar la respuesta. Inténtelo de nuevo."],
  "Fotografia inválida. Use JPG, PNG ou WebP.": ["Invalid photo. Use JPG, PNG or WebP.", "Foto no válida. Use JPG, PNG o WebP."],
  "Não foi possível ler a fotografia. Tire outra com mais luz, ou preencha à mão.": ["Could not read the photo. Take another with more light, or fill it in by hand.", "No se pudo leer la foto. Haga otra con más luz, o rellénela a mano."],
  "Escreva o texto da reclamação.": ["Write the complaint text.", "Escriba el texto de la reclamación."],
  "Data da reclamação inválida.": ["Invalid complaint date.", "Fecha de la reclamación no válida."],
  "Créditos insuficientes": ["Not enough credits", "No tiene créditos suficientes"],
  "A IA não devolveu texto. Tente novamente.": ["The AI returned no text. Please try again.", "La IA no devolvió texto. Inténtelo de nuevo."],
  "Não foi possível preparar a resposta. Tente novamente.": ["Could not prepare the reply. Please try again.", "No se pudo preparar la respuesta. Inténtelo de nuevo."],
  // Social PR 1: fotos e vídeos
  "Escreva a ideia do post (pelo menos 3 caracteres) ou envie fotos ou vídeos.": ["Write the post idea (at least 3 characters) or upload photos or videos.", "Escriba la idea del post (al menos 3 caracteres) o envíe fotos o vídeos."],
  "O envio de fotos e vídeos ainda não está disponível. Pode gerar textos só com a ideia.": ["Uploading photos and videos isn't available yet. You can generate texts from the idea alone.", "El envío de fotos y vídeos aún no está disponible. Puede generar textos solo con la idea."],
  "O envio de fotos e vídeos ainda não está disponível.": ["Uploading photos and videos isn't available yet.", "El envío de fotos y vídeos aún no está disponible."],
  "Envio só a partir da app.": ["Uploads only from the app.", "Envíos solo desde la aplicación."],
  "Não foi possível preparar o envio. Tente outra vez.": ["Could not prepare the upload. Please try again.", "No se pudo preparar el envío. Inténtelo de nuevo."],
  "Ficheiro não encontrado.": ["File not found.", "Archivo no encontrado."],
  "Não foi possível confirmar os ficheiros. Tente outra vez.": ["Could not check the files. Please try again.", "No se pudieron comprobar los archivos. Inténtelo de nuevo."],
  "Um ficheiro ainda não acabou de ser enviado. Espere pelo fim do envio.": ["A file hasn't finished uploading. Wait until the upload ends.", "Un archivo aún no ha terminado de enviarse. Espere a que termine el envío."],
  "Um ficheiro passa o tamanho permitido.": ["A file is larger than allowed.", "Un archivo supera el tamaño permitido."],
  "Há um ficheiro inválido.": ["One of the files is invalid.", "Hay un archivo no válido."],
  "Há um ficheiro que não é foto nem vídeo.": ["One of the files is neither a photo nor a video.", "Hay un archivo que no es foto ni vídeo."],
  "Só pode usar 1 vídeo por post.": ["You can use only 1 video per post.", "Solo puede usar 1 vídeo por post."],
  "Use até 10 fotos ou 1 vídeo por post, não os dois.": ["Use up to 10 photos or 1 video per post, not both.", "Use hasta 10 fotos o 1 vídeo por post, no ambos."],
  "Redes inválidas.": ["Invalid networks.", "Redes no válidas."],
  "Rede desconhecida.": ["Unknown network.", "Red desconocida."],
  "Escolha pelo menos uma rede.": ["Choose at least one network.", "Elija al menos una red."],
  "Falta a descrição da imagem.": ["The image description is missing.", "Falta la descripción de la imagen."],
  "Falta o texto a traduzir.": ["The text to translate is missing.", "Falta el texto que traducir."],
  "A imagem tem de ser PNG, JPEG ou WebP.": ["The image must be PNG, JPEG or WebP.", "La imagen debe ser PNG, JPEG o WebP."],
  "A imagem é demasiado grande.": ["The image is too large.", "La imagen es demasiado grande."],
  "As hashtags têm mais de 300 caracteres.": ["The hashtags are longer than 300 characters.", "Los hashtags tienen más de 300 caracteres."],
  "O contacto tem mais de 200 caracteres.": ["The contact is longer than 200 characters.", "El contacto tiene más de 200 caracteres."],
  "O nome tem mais de 80 caracteres.": ["The name is longer than 80 characters.", "El nombre tiene más de 80 caracteres."],
  "Língua inválida.": ["Invalid language.", "Idioma no válido."],
  "Tom inválido.": ["Invalid tone.", "Tono no válido."],
  "Proporção inválida.": ["Invalid aspect ratio.", "Proporción no válida."],
  "Opção do nome inválida.": ["Invalid name option.", "Opción de nombre no válida."],
  "A Visibilidade na IA está nos planos Essencial, Profissional e Agência.": ["AI Visibility is included in the Essencial, Professional and Agency plans.", "La Visibilidad en la IA está en los planes Essencial, Profesional y Agencia."],
  "Escreva pelo menos uma pergunta.": ["Write at least one question.", "Escriba al menos una pregunta."],
  "Cada pergunta precisa de pelo menos 5 caracteres.": ["Each question needs at least 5 characters.", "Cada pregunta necesita al menos 5 caracteres."],
};

/** Mensagens com números ou nomes no meio. */
export const PATTERNS: Array<[RegExp, string, string]> = [
  [/^A cidade tem mais de (\d+) caracteres\.$/, "The city is longer than $1 characters.", "La ciudad tiene más de $1 caracteres."],
  [/^A descrição tem mais de (\d+) caracteres\.$/, "The description is longer than $1 characters.", "La descripción tiene más de $1 caracteres."],
  [/^A ideia tem mais de (\d+) caracteres\.$/, "The idea is longer than $1 characters.", "La idea tiene más de $1 caracteres."],
  [/^O texto tem mais de (\d+) caracteres\.$/, "The text is longer than $1 characters.", "El texto tiene más de $1 caracteres."],
  [/^Cada pergunta tem no máximo (\d+) caracteres\.$/, "Each question can have up to $1 characters.", "Cada pregunta puede tener como máximo $1 caracteres."],
  [/^No máximo (\d+) perguntas\.$/, "Up to $1 questions.", "Como máximo $1 preguntas."],
  [/^Faltou o texto para (.+)\. Tente outra vez\.$/, "The text for $1 is missing. Please try again.", "Falta el texto para $1. Inténtelo de nuevo."],
  [/^Valor inválido em (\w+)\.$/, "Invalid value in $1.", "Valor no válido en $1."],
  [/^Só pode usar até (\d+) fotos por post\.$/, "You can use up to $1 photos per post.", "Solo puede usar hasta $1 fotos por post."],
  [/^«(.+)» não pode ser usado\. Envie fotos JPG, PNG, HEIC ou WebP, ou vídeos MP4 ou MOV\.$/, "«$1» can't be used. Upload JPG, PNG, HEIC or WebP photos, or MP4 or MOV videos.", "«$1» no se puede usar. Envíe fotos JPG, PNG, HEIC o WebP, o vídeos MP4 o MOV."],
  [/^«(.+)» está vazio\.$/, "«$1» is empty.", "«$1» está vacío."],
  [/^A foto «(.+)» tem (.+), mais do que os (.+) permitidos\.$/, "The photo «$1» is $2, more than the $3 allowed.", "La foto «$1» ocupa $2, más de los $3 permitidos."],
  [/^O vídeo tem ([\d,]+ [MG]B), mais do que os (.+) permitidos\. No telemóvel, grave em 1080p em vez de 4K, ou corte o vídeo antes de o enviar\.$/, "The video is $1, more than the $2 allowed. On your phone, record in 1080p instead of 4K, or trim the video before uploading.", "El vídeo ocupa $1, más de los $2 permitidos. En el móvil, grabe en 1080p en lugar de 4K, o recorte el vídeo antes de enviarlo."],
  [/^O vídeo tem (.+), mais do que os (.+) permitidos\. Corte-o antes de o enviar\.$/, "The video is $1 long, more than the $2 allowed. Trim it before uploading.", "El vídeo dura $1, más de los $2 permitidos. Recórtelo antes de enviarlo."],
];

/** Língua do pedido: X-RJ-Lang, depois Accept-Language, depois português. */
export function requestLang(headers: Record<string, unknown>): MsgLang {
  const pick = (v: string): MsgLang | null => (v.startsWith("en") ? "en" : v.startsWith("es") ? "es" : v.startsWith("pt") ? "pt" : null);
  const own = String(headers["x-rj-lang"] || "").trim().toLowerCase();
  if (own) return pick(own) || "pt";
  for (const part of String(headers["accept-language"] || "").toLowerCase().split(",")) {
    const l = pick(part.trim());
    if (l) return l;
  }
  return "pt";
}

/** Traduz uma mensagem do servidor; se não a conhecer, devolve-a como está. */
export function translateMessage(text: string, lang: MsgLang): string {
  if (lang === "pt" || !text) return text;
  const idx = lang === "en" ? 0 : 1;
  const exact = MESSAGES[text];
  if (exact) return exact[idx];
  for (const [re, en, es] of PATTERNS) if (re.test(text)) return text.replace(re, idx === 0 ? en : es);
  return text;
}
