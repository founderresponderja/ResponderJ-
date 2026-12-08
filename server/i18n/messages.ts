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
  // 2.ª parte (08/12/2026): conta, agência, respostas, extensão, Sofia da app, reportes, backoffice
  "Autenticação necessária.": ["Sign-in required.", "Es necesario iniciar sesión."],
  "Autenticação necessária": ["Sign-in required", "Es necesario iniciar sesión"],
  "Utilizador não autenticado": ["You are not signed in", "No ha iniciado sesión"],
  "Não tem permissão para aceder a este recurso.": ["You don't have permission to access this.", "No tiene permiso para acceder a esto."],
  "Funcionalidade indisponível no plano atual.": ["This feature isn't available on your current plan.", "Esta función no está disponible en su plan actual."],
  "Modo de teste reservado a operadores.": ["Test mode is for operators only.", "El modo de prueba es solo para operadores."],
  "Só é possível ver como contas-sandbox.": ["You can only view as sandbox accounts.", "Solo se puede ver como cuentas sandbox."],
  "Acesso negado - Apenas administradores": ["Access denied - administrators only", "Acceso denegado: solo administradores"],
  "Acesso negado": ["Access denied", "Acceso denegado"],
  "Não autorizado": ["Not allowed", "No autorizado"],
  "Campos obrigatórios em falta": ["Required fields are missing", "Faltan campos obligatorios"],
  "Mensagem enviada com sucesso": ["Message sent", "Mensaje enviado"],
  "Erro interno do servidor": ["Something went wrong on our side", "Se ha producido un error en nuestro servidor"],
  "Erro desconhecido": ["Unknown error", "Error desconocido"],
  "Utilizador não encontrado.": ["User not found.", "Usuario no encontrado."],
  "Não foi possível carregar a conta.": ["Could not load the account.", "No se pudo cargar la cuenta."],
  "Não foi possível exportar os dados.": ["Could not export the data.", "No se pudieron exportar los datos."],
  "Valor inválido.": ["Invalid value.", "Valor no válido."],
  "Para confirmar, escreva o email da conta.": ["To confirm, type the account email.", "Para confirmar, escriba el email de la cuenta."],
  "Não foi possível apagar a conta. Nada foi apagado na base de dados; tente novamente.": ["Could not delete the account. Nothing was deleted from the database; please try again.", "No se pudo eliminar la cuenta. No se ha eliminado nada de la base de datos; inténtelo de nuevo."],
  "Indique os documentos aceites.": ["Say which documents you accept.", "Indique los documentos aceptados."],
  "Identificador em falta.": ["The identifier is missing.", "Falta el identificador."],

  // Agência e equipa
  "Convite inválido ou expirado": ["Invalid or expired invitation", "Invitación no válida o caducada"],
  "Erro ao validar convite": ["Could not check the invitation", "No se pudo comprobar la invitación"],
  "Este convite é para outro email.": ["This invitation is for another email.", "Esta invitación es para otro email."],
  "Convite aceite com sucesso": ["Invitation accepted", "Invitación aceptada"],
  "Convite enviado por email": ["Invitation sent by email", "Invitación enviada por email"],
  "Convite criado, mas o email não foi enviado": ["Invitation created, but the email wasn't sent", "Invitación creada, pero el email no se ha enviado"],
  "Só o dono ou um administrador da agência pode gerir a equipa.": ["Only the owner or an agency administrator can manage the team.", "Solo el propietario o un administrador de la agencia puede gestionar el equipo."],
  "Erro ao verificar a agência.": ["Could not check the agency.", "No se pudo comprobar la agencia."],
  "Utilizador não pertence a uma agência": ["This user doesn't belong to an agency", "Este usuario no pertenece a una agencia"],
  "Email inválido": ["Invalid email", "Email no válido"],
  "Email inválido.": ["Invalid email.", "Email no válido."],
  "Membro não encontrado": ["Team member not found", "Miembro no encontrado"],
  "Função inválida": ["Invalid role", "Función no válida"],
  "Estado inválido": ["Invalid status", "Estado no válido"],
  "Disponível apenas no plano Agência.": ["Only available on the Agency plan.", "Disponible solo en el plan Agencia."],
  "Erro ao carregar clientes de agência": ["Could not load the agency's clients", "No se pudieron cargar los clientes de la agencia"],
  "Erro ao criar negócio da agência": ["Could not create the agency's business", "No se pudo crear el negocio de la agencia"],
  "Erro ao atualizar negócio da agência": ["Could not update the agency's business", "No se pudo actualizar el negocio de la agencia"],
  "Erro ao remover negócio da agência": ["Could not remove the agency's business", "No se pudo eliminar el negocio de la agencia"],
  "Não foi possível gerar o resumo da agência.": ["Could not build the agency summary.", "No se pudo generar el resumen de la agencia."],

  // Perfil do negócio e respostas
  "Não foi possível carregar o perfil do negócio.": ["Could not load the business profile.", "No se pudo cargar el perfil del negocio."],
  "Escreva o nome do negócio.": ["Type the business name.", "Escriba el nombre del negocio."],
  "Não foi possível guardar o perfil do negócio.": ["Could not save the business profile.", "No se pudo guardar el perfil del negocio."],
  "Esta avaliação já tem uma resposta ativa.": ["This review already has an active reply.", "Esta reseña ya tiene una respuesta activa."],
  "Falha na geração da resposta": ["Could not generate the reply", "No se pudo generar la respuesta"],
  "Esta resposta já foi aceite ou descartada.": ["This reply has already been accepted or discarded.", "Esta respuesta ya se ha aceptado o descartado."],
  "Esta resposta já não pode ser refeita.": ["This reply can no longer be redone.", "Esta respuesta ya no se puede rehacer."],
  "Falha ao aceitar resposta": ["Could not accept the reply", "No se pudo aceptar la respuesta"],
  "Falha ao descartar resposta": ["Could not discard the reply", "No se pudo descartar la respuesta"],
  "Falha ao regenerar resposta": ["Could not redo the reply", "No se pudo rehacer la respuesta"],
  "Limite de 3 tentativas atingido. Pode aceitar, editar ou descartar a resposta.": ["Limit of 3 attempts reached. You can accept, edit or discard the reply.", "Límite de 3 intentos alcanzado. Puede aceptar, editar o descartar la respuesta."],
  "Não é possível refazer: o texto da avaliação não foi guardado com esta resposta. Crie uma nova resposta.": ["This reply can't be redone: the review text wasn't saved with it. Create a new reply.", "No se puede rehacer: el texto de la reseña no se guardó con esta respuesta. Cree una respuesta nueva."],
  "Não foi possível carregar as avaliações.": ["Could not load the reviews.", "No se pudieron cargar las reseñas."],
  "Não foi possível guardar a avaliação.": ["Could not save the review.", "No se pudo guardar la reseña."],
  "Texto da resposta inválido.": ["Invalid reply text.", "Texto de la respuesta no válido."],
  "Regra não encontrada": ["Rule not found", "Regla no encontrada"],
  "Post não encontrado": ["Post not found", "Publicación no encontrada"],
  "Falha na publicação": ["Could not post", "No se pudo publicar"],

  // Extensão de Chrome
  "Indisponível em modo de teste.": ["Not available in test mode.", "No disponible en modo de prueba."],
  "Chave não encontrada.": ["Key not found.", "Clave no encontrada."],
  "Ligue a extensão com uma chave criada na app (Definições → Extensão de Chrome).": ["Connect the extension with a key created in the app (Settings → Chrome extension).", "Conecte la extensión con una clave creada en la aplicación (Ajustes → Extensión de Chrome)."],
  "Esta chave já não é válida. Crie uma nova na app.": ["This key is no longer valid. Create a new one in the app.", "Esta clave ya no es válida. Cree una nueva en la aplicación."],
  "Conta indisponível.": ["Account unavailable.", "Cuenta no disponible."],
  "Selecione o texto da avaliação.": ["Select the review text.", "Seleccione el texto de la reseña."],
  "O texto é demasiado longo (máximo 5000 caracteres).": ["The text is too long (maximum 5000 characters).", "El texto es demasiado largo (máximo 5000 caracteres)."],
  "Negócio inválido.": ["Invalid business.", "Negocio no válido."],
  "A IA não devolveu respostas. Tente novamente.": ["The AI returned no replies. Please try again.", "La IA no devolvió respuestas. Inténtelo de nuevo."],
  "Não foi possível gerar. Tente novamente.": ["Could not generate. Please try again.", "No se pudo generar. Inténtelo de nuevo."],

  // Reportar um erro e pedidos de avaliação
  "Descreva o erro (pelo menos 10 caracteres).": ["Describe the problem (at least 10 characters).", "Describa el error (al menos 10 caracteres)."],
  "A descrição pode ter no máximo 5000 caracteres.": ["The description can have at most 5000 characters.", "La descripción puede tener como máximo 5000 caracteres."],
  "Não foi possível registar o reporte. Tente novamente.": ["Could not save the report. Please try again.", "No se pudo registrar el informe. Inténtelo de nuevo."],
  "Página não encontrada.": ["Page not found.", "Página no encontrada."],
  "Página não encontrada": ["Page not found", "Página no encontrada"],
  "Não foi possível preparar a página. Tente novamente.": ["Could not prepare the page. Please try again.", "No se pudo preparar la página. Inténtelo de nuevo."],
  "A mensagem pode ter no máximo 600 caracteres.": ["The message can have at most 600 characters.", "El mensaje puede tener como máximo 600 caracteres."],

  // Sofia da app
  "IA não configurada.": ["AI is not set up.", "La IA no está configurada."],
  "Mensagem vazia.": ["Empty message.", "Mensaje vacío."],
  "A Sofia não conseguiu responder agora.": ["Sofia couldn't answer right now.", "Sofia no ha podido responder ahora."],
  "Deixei as propostas abaixo para confirmar.": ["I've left the proposals below for you to confirm.", "He dejado las propuestas abajo para que las confirme."],
  "Demorei demasiado a responder. Pode tentar outra vez, com um pedido mais curto?": ["I took too long to answer. Could you try again with a shorter request?", "He tardado demasiado en responder. ¿Puede intentarlo de nuevo con una petición más corta?"],
  "A análise demorou mais do que o previsto, mas deixei abaixo as propostas que já tinha preparado.": ["The analysis took longer than expected, but I've left below the proposals I had already prepared.", "El análisis ha tardado más de lo previsto, pero he dejado abajo las propuestas que ya tenía preparadas."],
  "A análise está a demorar mais do que o previsto. Experimente pedir por partes (por exemplo, só os erros críticos ou um erro de cada vez).": ["The analysis is taking longer than expected. Try asking in parts (for example, only the critical problems, or one problem at a time).", "El análisis está tardando más de lo previsto. Pruebe a pedirlo por partes (por ejemplo, solo los errores críticos o un error cada vez)."],

  // Treino da IA, guia de chaves e conteúdos (áreas antigas)
  "Análise completa disponível apenas nos planos Profissional e Agência": ["Full analysis is only available on the Professional and Agency plans", "El análisis completo solo está disponible en los planes Profesional y Agencia"],
  "Análise de IA concluída com sucesso": ["AI analysis completed", "Análisis de IA completado"],
  "Erro interno na análise de IA": ["Something went wrong in the AI analysis", "Se ha producido un error en el análisis de IA"],
  "Erro ao obter tipos de resposta": ["Could not load the reply types", "No se pudieron cargar los tipos de respuesta"],
  "Geração de exemplos disponível apenas nos planos pagos": ["Example generation is only available on paid plans", "La generación de ejemplos solo está disponible en los planes de pago"],
  "Tipo de resposta é obrigatório": ["The reply type is required", "El tipo de respuesta es obligatorio"],
  "Erro na geração de exemplos": ["Could not generate the examples", "No se pudieron generar los ejemplos"],
  "Análise rápida concluída": ["Quick analysis completed", "Análisis rápido completado"],
  "Erro na análise rápida": ["Could not run the quick analysis", "No se pudo hacer el análisis rápido"],
  "Sistema de treino de IA operacional": ["AI training is working", "El entrenamiento de la IA funciona"],
  "Erro ao verificar o estado do sistema": ["Could not check the system status", "No se pudo comprobar el estado del sistema"],
  "Erro ao gerar guia": ["Could not build the guide", "No se pudo generar la guía"],
  "Erro ao verificar o estado": ["Could not check the status", "No se pudo comprobar el estado"],
  "Chave de API não encontrada": ["API key not found", "Clave de API no encontrada"],
  "Erro ao obter informações": ["Could not load the information", "No se pudo cargar la información"],
  "Conteúdo atualizado com sucesso": ["Content updated", "Contenido actualizado"],
  "Erro não encontrado": ["Problem not found", "Error no encontrado"],
  "Erro corrigido com sucesso": ["Problem fixed", "Error corregido"],
  "Erro ignorado com sucesso": ["Problem ignored", "Error ignorado"],
  "Erro interno do servidor durante análise de IA": ["Something went wrong on our side during the AI analysis", "Se ha producido un error en nuestro servidor durante el análisis de IA"],

  // Backoffice (operadores)
  "Incidente não encontrado.": ["Incident not found.", "Incidencia no encontrada."],
  "Nota vazia.": ["Empty note.", "Nota vacía."],
  "Para resolver, use 'Dar como resolvido'.": ["To resolve it, use 'Mark as resolved'.", "Para resolverlo, use 'Dar por resuelto'."],
  "Classificação inválida.": ["Invalid classification.", "Clasificación no válida."],
  "Já está resolvido.": ["It's already resolved.", "Ya está resuelto."],
  "Esse email é de uma conta-sandbox.": ["That email belongs to a sandbox account.", "Ese email es de una cuenta sandbox."],
  "Essa conta já é operador.": ["That account is already an operator.", "Esa cuenta ya es operador."],
  "Essa conta é de um cliente com subscrição paga. Use outro email para o operador.": ["That account belongs to a customer with a paid subscription. Use another email for the operator.", "Esa cuenta es de un cliente con suscripción de pago. Use otro email para el operador."],
  "Não pode remover a sua própria conta.": ["You can't remove your own account.", "No puede eliminar su propia cuenta."],
  "Operador não encontrado.": ["Operator not found.", "Operador no encontrado."],
  "O super administrador não pode ser removido.": ["The super administrator can't be removed.", "El superadministrador no se puede eliminar."],
  "Há uma transferência em curso com este operador. Cancele-a primeiro.": ["There's a transfer in progress with this operator. Cancel it first.", "Hay una transferencia en curso con este operador. Cancélela primero."],
  "O envio de email não está configurado.": ["Email sending isn't set up.", "El envío de email no está configurado."],
  "Já existe uma transferência em curso.": ["A transfer is already in progress.", "Ya hay una transferencia en curso."],
  "Transferência não encontrada ou expirada.": ["Transfer not found or expired.", "Transferencia no encontrada o caducada."],
  "Transferência não encontrada.": ["Transfer not found.", "Transferencia no encontrada."],
  "Código errado 5 vezes. Transferência cancelada.": ["Wrong code 5 times. Transfer cancelled.", "Código incorrecto 5 veces. Transferencia cancelada."],
  "Código errado.": ["Wrong code.", "Código incorrecto."],
  "Erro técnico não encontrado.": ["Technical error not found.", "Error técnico no encontrado."],
  "Não foi possível marcar como visto.": ["Could not mark as seen.", "No se pudo marcar como visto."],
  "Cliente inválido.": ["Invalid customer.", "Cliente no válido."],
  "Cliente não encontrado.": ["Customer not found.", "Cliente no encontrado."],
  "Esta conta é de um operador.": ["This account belongs to an operator.", "Esta cuenta es de un operador."],
  "Indique o motivo (mínimo 3 caracteres).": ["Give the reason (at least 3 characters).", "Indique el motivo (mínimo 3 caracteres)."],
  "Valor de créditos inválido.": ["Invalid credit amount.", "Cantidad de créditos no válida."],
  "Plano inválido.": ["Invalid plan.", "Plan no válido."],
  "Data de fim inválida.": ["Invalid end date.", "Fecha de fin no válida."],
  "Sandbox desconhecida.": ["Unknown sandbox.", "Sandbox desconocida."],
  "Conta-sandbox em falta.": ["The sandbox account is missing.", "Falta la cuenta sandbox."],

  // Carrossel do Instagram (08/12/2026)
  "O carrossel do Instagram está nos planos Profissional e Agência.": ["The Instagram carousel is in the Professional and Agency plans.", "El carrusel de Instagram está en los planes Profesional y Agencia."],
  "Rascunho não encontrado.": ["Draft not found.", "Borrador no encontrado."],
  "Carrossel não encontrado.": ["Carousel not found.", "Carrusel no encontrado."],
  "Este carrossel já usou todas as tentativas de imagens. Crie um carrossel novo.": ["This carousel has used all its image attempts. Create a new carousel.", "Este carrusel ya ha usado todos los intentos de imágenes. Cree un carrusel nuevo."],
  "Imagem do carrossel inválida.": ["Invalid carousel image.", "Imagen del carrusel no válida."],
  "A IA não devolveu imagem. Tente outra vez.": ["The AI didn't return an image. Please try again.", "La IA no ha devuelto ninguna imagen. Inténtelo de nuevo."],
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
  [/^O vídeo tem (.+), mais do que os (.+) permitidos\. Corte-o antes de o enviar\.$/, "The video is $1 long, more than the $2 allowed. Trim it before uploading.", "El vídeo dura $1, más de los $2 permitidos. Recórtelo antes de enviarlo."],  // 2.ª parte (08/12/2026)
  [/^Indisponível em modo de teste: (.+)\.$/, "Not available in test mode: $1.", "No disponible en modo de prueba: $1."],
  [/^Indisponível para membros da equipa: (.+)\.$/, "Not available to team members: $1.", "No disponible para miembros del equipo: $1."],
  [/^Limite diário de (\d+) gerações de IA nas sandboxes atingido\.$/, "Daily limit of $1 AI generations in sandboxes reached.", "Límite diario de $1 generaciones de IA en las sandboxes alcanzado."],
  [/^Pode ter no máximo (\d+) chaves ativas\. Desligue uma antes\.$/, "You can have at most $1 active keys. Disconnect one first.", "Puede tener como máximo $1 claves activas. Desconecte una antes."],
  [/^Verificação concluída\. (\d+) problemas detectados pela IA\.$/, "Check completed. The AI found $1 problems.", "Comprobación completada. La IA ha detectado $1 problemas."],
  [/^(\d+) exemplos gerados para o tipo: (.+)$/, "$1 examples generated for the type: $2", "$1 ejemplos generados para el tipo: $2"],
  [/^Sequência de emails iniciada para o utilizador (.+)\.$/, "Email sequence started for user $1.", "Secuencia de emails iniciada para el usuario $1."],
  [/^Não foi possível enviar o email ao operador: (.+)$/, "Could not send the email to the operator: $1", "No se pudo enviar el email al operador: $1"],
  [/^Não foi possível enviar o email: (.+)$/, "Could not send the email: $1", "No se pudo enviar el email: $1"],
  [/^Não foi possível repor a sandbox: (.+)$/, "Could not reset the sandbox: $1", "No se pudo restablecer la sandbox: $1"],
  [/^Linha (\d+): falta email ou nome da empresa$/, "Row $1: email or company name is missing", "Fila $1: falta el email o el nombre de la empresa"],
  [/^Linha (\d+): Email inválido \((.*)\)$/, "Row $1: invalid email ($2)", "Fila $1: email no válido ($2)"],
  [/^Esta imagem já foi feita (\d+) vezes\. Escolha a que prefere ou retire-a\.$/, "This image has already been made $1 times. Choose the one you prefer or remove it.", "Esta imagen ya se ha hecho $1 veces. Elija la que prefiera o quítela."],
  [/^O carrossel tem de ter de (\d+) a (\d+) imagens\.$/, "The carousel must have $1 to $2 images.", "El carrusel debe tener de $1 a $2 imágenes."],
  [/^Erro na linha (\d+): (.+)$/, "Error in row $1: $2", "Error en la fila $1: $2"],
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
