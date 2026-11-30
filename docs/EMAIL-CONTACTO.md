# Email de contacto geral: geral@responderja.pt (opção B, decidida a 30/11/2026)

Não há caixa de correio em `@responderja.pt`. Os emails para qualquer endereço do domínio principal
(`geral@responderja.pt`, `privacidade@responderja.pt`…) chegam ao **Resend**, que avisa o site, e o
site reencaminha-os para **founder.responderja@gmail.com**, com «Responder a» o remetente.
Para mudar o destino, criar `CONTACT_FORWARD_TO` na Vercel.

Código: `server/routes/incidents.ts` (rota `/api/incidents/inbound-email`, a mesma dos erros e das
reclamações) e `server/services/contact-forward-logic.ts`. Os endereços do subdomínio
`suporte.responderja.pt` (erros e reclamações) continuam como estavam.

Os nomes dos ecrãs do Resend e do Gmail ficam como aparecem no site.

## 1. Resend: ligar a receção no domínio principal
1. **Domains → responderja.pt → Receiving → Enable**.
2. O Resend mostra um registo **MX** para `responderja.pt` (nome `@`). Copie o valor e a prioridade.

O aviso (webhook) `email.received` para `https://www.responderja.pt/api/incidents/inbound-email`
já existe e serve todos os domínios da conta: não é preciso criar outro.

## 2. Dominios.pt: criar o MX
Crie o registo **MX** no domínio `responderja.pt` (nome vazio ou `@`) com o valor e a prioridade do
Resend. Os MX levam o valor **sem** aspas. Pode demorar até uma hora a funcionar.

Atenção: com este MX, **todo** o email de `@responderja.pt` passa pelo Resend. Se um dia quiser
caixas de correio a sério nesse domínio, troca-se o MX.

## 3. Testar
Envie um email de outra conta para `geral@responderja.pt`. Deve chegar a founder.responderja@gmail.com
com o assunto `[geral@responderja.pt] …`. Responder a esse email responde ao remetente.

## 4. Gmail: responder como geral@responderja.pt (opcional)
Em founder.responderja@gmail.com: **Definições → Ver todas as definições → Contas e importação →
Enviar email como → Adicionar outro endereço de email**:
- Nome: Responder Já · Endereço: `geral@responderja.pt` · desmarcar «Tratar como alias».
- Servidor SMTP: `smtp.resend.com` · Porta: `465` · Nome de utilizador: `resend` ·
  Palavra-passe: uma chave do Resend só de envio (**API Keys → Create API Key → Sending access**,
  domínio `responderja.pt`). Cole a chave só no Gmail; não a envie no chat.
- Ligação segura com SSL. O Gmail manda um código para `geral@responderja.pt`: chega reencaminhado ao
  mesmo Gmail. Depois, ao responder, escolha «De: geral@responderja.pt».
