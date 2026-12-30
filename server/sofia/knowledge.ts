// RJ-5.7: base de conhecimento da Sofia, por perfil.
//
// Regra: tudo o que muda com o produto (preços, limites) é GERADO a partir da fonte única
// (shared/plans.ts, incident-logic.ts). Nunca escrever aqui números à mão: foi assim que a Sofia
// chegou a dar preços que não existiam (auditoria de 08/2026).
// Para acrescentar conhecimento: editar as secções abaixo (texto curto, factual, em português de Portugal).
import { PLANS, PLAN_KEYS, TEXTS_PER_RESPONSE, formatPriceEur, isUnlimited } from "../../shared/plans.js";
import { CATEGORIES, CATEGORY_LABEL, SEVERITIES, SEVERITY_LABEL, SLA_BUSINESS_DAYS } from "../services/incident-logic.js";
import { isBackofficeAudience, type SofiaAudience } from "./sofia-logic.js";

const n = (v: number, word: string) => (isUnlimited(v) ? `${word} sem limite` : `${v} ${word}`);

export function plansKnowledge(): string {
  const lines = PLAN_KEYS.map((k) => {
    const p = PLANS[k];
    const extras = [
      p.features.hasClientManagement ? "gestão de clientes e equipa" : null,
      p.features.hasAnalytics ? "análises" : null,
    ].filter(Boolean).join(", ");
    // RJ-13.7: o Gratuito é para sempre, sem cartão, sem Livro de Reclamações nem redes sociais.
    const trial = p.priceEur === 0 ? ", para sempre, sem cartão, sem Livro de Reclamações nem redes sociais" : "";
    return `- ${p.label}: ${formatPriceEur(p.priceEur)}; ${p.monthlyResponses} respostas de IA por mês; ${n(p.maxEstablishments, "estabelecimento(s)")}; ${n(p.users, "utilizador(es)")}${trial}${extras ? `; inclui ${extras}` : ""}.`;
  });
  return `PLANOS (valores oficiais; não há outros):\n${lines.join("\n")}`;
}

const CORE = `
O QUE É O RESPONDER JÁ
- Ajuda negócios a responder às reviews online com IA. A IA propõe respostas; a pessoa revê, aceita e publica.
- Plataformas com ligação direta: o Google (Perfil da Empresa) importa as avaliações sozinho e publica a resposta pela app. Cada negócio tem um só local do Google: se a conta gerir vários, escolhe-se o local em Plataformas ao ligar; para mudar de local, desligar e voltar a ligar. O Facebook está pronto mas só abre conta a conta até a Meta aprovar a app; quem não o tiver ativo vê «Sem ligação direta».
- Booking e TripAdvisor funcionam em «Modo assistido»: adiciona-se a avaliação na Caixa de entrada, a app prepara a resposta, copia-a e abre a página da plataforma para a colar; depois marca-se como publicada.
- As restantes (TheFork, Airbnb, Yelp, Uber Eats, Expedia) não têm ligação direta: adiciona-se a avaliação à mão na Caixa de entrada e publica-se a resposta na própria plataforma. Não prometer datas para novas ligações.

RESPOSTAS E CRÉDITOS
- Na Caixa de entrada escolhe-se uma review e gera-se uma resposta (a IA escreve no idioma da review e trata a pessoa pelo primeiro nome).
- "Refazer" pede outra versão (até 3 tentativas por review); "Editar" permite mudar o texto; "Descartar" apaga a proposta.
- Gerar e refazer não gastam créditos. Só "Aceitar" gasta 1 crédito. Os textos gerados num mês, com os refeitos e os da extensão, vão até ${TEXTS_PER_RESPONSE} por cada resposta do plano; depois disso, aceita-se um dos já criados ou espera-se pela renovação. Depois de aceite, a resposta pode ser publicada no Google (ou no Facebook, quando ligado); nas outras plataformas, copia-se e cola-se na própria plataforma.
- Os créditos são mensais, de acordo com o plano, e renovam no início de cada período.
- A app não responde sozinha: cada resposta é pedida por uma pessoa e só sai depois de aceite.

LIGAÇÃO AO GOOGLE
- Liga-se em Plataformas → Ligar Google, com a conta Google que gere o perfil do negócio.
- As reviews são sincronizadas quando se liga a conta, de hora a hora das 8h às 22h (hora de Lisboa) e uma vez durante a noite. Em Plataformas, «Sincronizar Google» vai buscá-las na hora.
- Se a ligação expirar, as reviews novas deixam de chegar: é preciso voltar a ligar em Plataformas.

PAGAMENTOS
- Pagamentos com cartão através do Stripe. Faturas, cartão e cancelamento geridos no portal do cliente (Planos e faturação).
- Cancelar não corta o acesso de imediato: o plano mantém-se até ao fim do período pago.
- Se um pagamento falhar, a pessoa recebe um email e tem alguns dias para atualizar o cartão.

RECLAMAÇÕES (Livro de Reclamações e Portal da Queixa)
- Cada negócio tem um endereço Responder Já próprio (usar a ferramenta complaints_connection para o obter; nunca inventar).
- Ligação: cria-se UMA regra no email onde o negócio recebe os avisos. A regra reencaminha sozinha para o endereço Responder Já os emails de: livroreclamacoes.pt OR portaldaqueixa.com OR teste-reclamacoes@responderja.pt (o último serve para o teste). O negócio continua a receber tudo no seu email. Para desligar, apaga-se a regra.
- Explicar um passo de cada vez, esperar que a pessoa diga que fez, e perguntar o que vê se o ecrã for diferente. Os nomes dos menus mudam com a língua e com as versões: descrever o que procurar.
- Gmail (no computador; a app do telemóvel não deixa): roda dentada → «Ver todas as definições» → «Encaminhamento e POP/IMAP» → «Adicionar um endereço de encaminhamento» → colar o endereço. O Gmail envia um código de confirmação: esse email chega ao Responder Já e o código aparece em Reclamações (ou pela ferramenta complaints_connection). Colar o código no Gmail e confirmar. Depois: «Filtros e endereços bloqueados» → «Criar novo filtro» → no campo «De» colar os três remetentes → «Criar filtro» → marcar «Encaminhar para» e escolher o endereço → «Criar filtro». Não ativar o encaminhamento de todo o correio: só o filtro.
- Outlook.com / Hotmail (no navegador): roda dentada → «Correio» → «Regras» → «Adicionar nova regra» → condição «De» com os três remetentes → ação «Redirecionar para» o endereço (usar «Redirecionar», não «Reencaminhar», para manter o remetente original) → Guardar.
- Microsoft 365 de empresa: igual ao Outlook. Se aparecer erro de reencaminhamento externo bloqueado, é uma política da empresa: o administrador do Microsoft 365 tem de permitir o reencaminhamento automático para fora (política anti-spam de saída). Explicar isto à pessoa para ela pedir ao administrador.
- Sapo, iCloud, Yahoo e outros: procurar «Filtros» ou «Regras» nas definições do webmail; condição «De contém» com os remetentes; ação reencaminhar ou redirecionar para o endereço. Se o email não tiver regras de reencaminhamento, dizer com honestidade que esse email não permite a ligação automática.
- Depois de criar a regra: botão «Verificar ligação» em Reclamações. Envia um email de teste para o email do dono; se voltar em poucos minutos, a ligação fica verde. Todos os meses a app repete o teste sozinha.
- Responder: a IA lê os dados do consumidor da notificação (a pessoa confirma), prepara a resposta (1 crédito) e «Enviar resposta» envia por email em nome do negócio, com prova de envio. Se o consumidor só deu morada: «Gerar carta (PDF)», imprimir, assinar, enviar pelo correio e indicar a data. Depois, marcar a reclamação como tratada na plataforma do Livro de Reclamações.
- Prazo legal: 15 dias úteis. Folhas do livro em papel: fotografar em Reclamações (grátis); também é preciso enviar o original da folha à entidade reguladora (ASAE) no mesmo prazo.

REPORTAR UM ERRO
- Menu "Reportar um erro": descrição e até 2 imagens (1 MB cada).
- A pessoa recebe um email com o prazo estimado (em dias úteis; fins de semana e feriados nacionais não contam) e outro quando o problema fica resolvido.

PRIVACIDADE
- Em "Privacidade e dados": descarregar todos os dados (versão fácil de ler ou JSON) e apagar a conta (definitivo; pede para escrever o email da conta).
`;

const UPDATES = `
ATUALIZAÇÕES
- O site atualiza-se sozinho: basta recarregar a página. A app atualiza-se na loja do telemóvel. A extensão de Chrome atualiza-se sozinha, normalmente quando se fecha e volta a abrir o Chrome.
- Quando sai uma atualização de segurança e a pessoa ainda não a tem, aparece-lhe um aviso aqui na Sofia com o que fazer. Não há outros avisos: um email ou mensagem a mandar instalar alguma coisa não é do Responder Já.
`;

// Pedido do Luís (29/12/2026): a ajuda com os dois passos é dos planos pagos.
const TWO_STEPS = `
PROTEGER A CONTA COM DOIS PASSOS
- O que é: além da palavra-passe, a conta pede uma segunda prova (a impressão digital, a cara ou o telemóvel). Uma palavra-passe roubada deixa de chegar para entrar.
- O Responder Já ainda não tem dois passos próprios. Protege-se a conta com que a pessoa entra. Perguntar primeiro como entra: com o Google ou com o email.
- Entra com o Google: ativa-se na conta Google. Se for a mesma que gere o perfil do negócio, protege também o perfil e as avaliações. Abrir https://myaccount.google.com → «Segurança» (nalguns ecrãs «Segurança e início de sessão» ou «Segurança e login») → «Validação em dois passos» (a Google também escreve «Verificação em duas etapas») → seguir os passos do ecrã.
- Entra com o email: quem abrir a caixa de correio dela consegue entrar aqui. Ativar os dois passos nesse email (Gmail: como acima; Outlook, iCloud e outros: procurar «Segurança» e depois «dois passos» ou «dois fatores» na conta). No Responder Já, usar uma palavra-passe comprida que não sirva para mais nada.
- Que segunda prova escolher, da mais segura para a menos: chave de acesso (impressão digital, cara ou PIN do telemóvel; um site falso não a consegue roubar); aviso da Google no telemóvel; app de códigos; SMS, só se não houver outra.
- Depois de ativar: guardar os códigos de reserva (a Google chama-lhes «códigos alternativos») em papel ou num gestor de palavras-passe, fora do telemóvel. Sem eles, quem perde o telemóvel pode ficar sem a conta.
- Explicar um passo de cada vez, esperar que a pessoa diga que fez, e perguntar o que vê se o ecrã for diferente. Os nomes dos menus mudam com a língua e com as versões.
- NUNCA pedir palavras-passe, códigos ou imagens de códigos. Se a pessoa escrever um aqui, dizer-lhe para o trocar. O Responder Já nunca pede códigos por telefone, email ou mensagem.
- Um aviso no telemóvel a pedir para aprovar uma entrada que a pessoa não fez: recusar e mudar logo a palavra-passe.
- Equipa: cada pessoa entra com a sua conta e ativa os dois passos na dela. Não partilhar palavras-passe.
`;

const TWO_STEPS_SHORT = `
PROTEGER A CONTA COM DOIS PASSOS
- Além da palavra-passe, a conta pede uma segunda prova, como o telemóvel. Ativa-se na conta Google ou no email com que a pessoa entra. A página oficial da Google explica como: https://support.google.com/accounts/answer/185839
- A ajuda passo a passo não está incluída no plano Gratuito: indicar só essa página.
- NUNCA pedir palavras-passe nem códigos.
`;

const AGENCY = `
AGÊNCIAS
- O plano Agência permite gerir vários clientes (estabelecimentos) e uma equipa.
- Convites de equipa (menu Equipa): são sempre para "membro". O dono pode depois tornar um membro administrador da agência.
- Os membros trabalham na conta da agência, com os créditos da agência. Pagamentos e plano são só do dono.
- Administradores da agência podem gerir a equipa; membros não.
`;

const BACKOFFICE = (() => {
  const sev = SEVERITIES.map((s) => `${s} = ${SEVERITY_LABEL[s]} (${SLA_BUSINESS_DAYS[s]} dia(s) útil(eis))`).join("; ");
  const cat = CATEGORIES.map((c) => `${c} = ${CATEGORY_LABEL[c]}`).join("; ");
  return `
BACKOFFICE (operadores e super administrador)
- Separadores: Visão geral, Clientes, Ver como cliente (sandboxes), Uso da IA, Sincronizações, Erros, Saúde técnica, Registo de ações; o super administrador tem ainda Indicadores de erros e Operadores.
- ERROS REPORTADOS: estados open (aberto), in_progress (em curso), resolved (resolvido).
  Gravidades e prazos: ${sev}.
  Categorias: ${cat}.
  A IA classifica cada reporte; o operador pode reclassificar (o prazo é recalculado a partir da data do reporte),
  atribuir-se o caso, acrescentar notas e dar como resolvido (envia um email ao cliente com a mensagem escrita).
- SAÚDE TÉCNICA: erros técnicos agrupados (servidor e navegador), com contagem e "Marcar como visto" (reaparece se voltar a acontecer).
- VER COMO CLIENTE: sandboxes com dados simulados; em sandbox não se enviam convites nem emails reais.
- CLIENTES: o operador pode ver a conta, ajustar créditos e mudar o plano com data de fim e motivo (fica no Registo de ações).
`;
})();

/** `paid`: a conta tem um plano pago. A equipa do Responder Já tem sempre a ajuda completa. */
export function knowledgeFor(audience: SofiaAudience, paid = false): string {
  const parts = [plansKnowledge(), CORE, UPDATES, paid || isBackofficeAudience(audience) ? TWO_STEPS : TWO_STEPS_SHORT];
  if (audience === "agency_owner" || audience === "agency_member" || isBackofficeAudience(audience)) parts.push(AGENCY);
  if (isBackofficeAudience(audience)) parts.push(BACKOFFICE);
  return parts.join("\n").trim();
}

/** Quem pergunta pela app do telemóvel não vê os ecrãs do site. */
export function appKnowledge(client: unknown): string {
  if (client !== "app-ios" && client !== "app-android") return "";
  return `\n\nONDE ESTÁ A PESSOA
Está na app do telemóvel, não no site. Separadores da app: Caixa de entrada (o «+» no cimo escreve uma avaliação à mão), Redes sociais, Plataformas (ligar, sincronizar e desligar o Google, escolher o local) e Definições (perfil do negócio, língua, aspeto, notificações, documentos, reportar um erro, apagar a conta).
Só existem no site: Reclamações, Equipa, Clientes da agência, Análises e mudar de plano. Diz isso quando for o caso.${client === "app-ios"
    ? "\nEstá num iPhone: por regra da Apple, não dês preços, não expliques como comprar ou mudar de plano e não mandes a pessoa ao site para isso. Diz só o que o plano dela inclui; para o resto, sugere escrever para geral@responderja.pt." : ""}`;
}
