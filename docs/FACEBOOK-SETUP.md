# Ligação ao Facebook (RJ-4.7)

A ligação está pronta no código:
- ler as recomendações (reviews) de uma página;
- responder como a página;
- apagar a resposta;
- escolher a página quando a pessoa gere várias;
- pedido de apagamento de dados da Meta.

Até a Meta aprovar a app, só funciona para as contas com papel na app da Meta e cujo email esteja em `FACEBOOK_TEST_EMAILS`. Os outros clientes continuam a ver "Em breve".

Os nomes dos ecrãs da Meta ficam em inglês, como aparecem no site. A Meta muda estes ecrãs com frequência; se algum nome não bater certo, procure o equivalente.

## 1. Criar a app na Meta (pode ser feito já)

1. Entre em https://developers.facebook.com com a sua conta pessoal do Facebook e abra **My Apps → Create App**.
2. Escolha o caso de uso de gestão de páginas ou empresa (**Business**), dê o nome "Responder Já" e crie a app.
3. Adicione o produto **Facebook Login for Business**.
4. Em **Facebook Login for Business → Settings → Valid OAuth Redirect URIs**, ponha:
   `<APP_BASE_URL>/api/platforms/callback/facebook`
   Use exatamente o mesmo endereço que está em `APP_BASE_URL` na Vercel, por exemplo `https://www.responderja.pt/api/platforms/callback/facebook`.
5. Em **App settings → Basic**, preencha:
   - **Privacy Policy URL**: `https://www.responderja.pt/privacy`
   - **Terms of Service URL**: `https://www.responderja.pt/terms`
   - **User data deletion → Data deletion callback URL**: `<APP_BASE_URL>/api/platforms/facebook/data-deletion`
   - ícone e categoria.
6. Em **App roles → Roles**, quem criou a app já é administrador. Para mais pessoas de teste, adicione-as como **Testers**; cada uma tem de aceitar o convite no Facebook.

## 2. Variáveis na Vercel (Settings → Environment Variables, Production)

Coloque os valores diretamente na Vercel. Não os cole no chat.

| Variável | Valor |
| --- | --- |
| `FACEBOOK_APP_ID` | O **App ID** (App settings → Basic) |
| `FACEBOOK_APP_SECRET` | O **App Secret** (App settings → Basic → Show) |
| `FACEBOOK_TEST_EMAILS` | Emails das contas da Responder Já que podem testar, separados por vírgula |
| `FACEBOOK_REVIEWS_ENABLED` | Não criar já. Fica `true` só depois da aprovação da Meta |

Depois de gravar as variáveis, faça **Redeploy**.

## 3. Testar

1. Entre na Responder Já com uma conta cujo email esteja em `FACEBOOK_TEST_EMAILS`.
2. Abra **Plataformas → Facebook → Conectar** e faça login com a conta do Facebook que tem papel na app.
3. Se gerir várias páginas, escolha a página no cartão do Facebook.
4. Abra a **Caixa de entrada → Sincronizar**. As recomendações da página aparecem com a plataforma Facebook.
5. Gere uma resposta, aceite-a e publique-a. A resposta aparece como comentário da página na recomendação.
6. Cancelar a publicação apaga esse comentário.

## 4. Aprovação da Meta (quando o Claude avisar)

Só se pede a aprovação quando estas três condições estiverem cumpridas:
- atividade aberta nas Finanças como empresário em nome individual (GATE-2). **Não é preciso empresa constituída nem NIPC**: a Meta aceita o tipo de negócio «Sole proprietorship» (empresário em nome individual), identificado pelo NIF;
- política de privacidade e termos publicados (GATE-3), incluindo o tratamento dos dados do Facebook;
- teste do passo 3 feito com sucesso.

Passos:
1. **Business Verification** no Meta Business Manager (Business settings → Security Centre → Start verification):
   - **Business type**: Sole proprietorship.
   - **Legal business name** e **morada**: exatamente como aparecem nos documentos oficiais (nome completo do empresário; pode juntar «Amplia Solutions» como nome comercial em *Alternative business name*).
   - **Documentos**: oficiais e atuais, com o nome e a morada. Exemplos: declaração de início de atividade ou certidão de situação fiscal emitidas pelas Finanças, extrato bancário da conta usada na atividade. A Meta não aceita faturas, documentos preenchidos pelo próprio, impressões do site nem declarações de IRS entregues pelo próprio. A lista oficial por país está em https://www.facebook.com/business/help/159334372093366 — confirmar lá antes de enviar.
   - **Contacto**: o email de verificação tem de ser do mesmo domínio do site (ex.: `geral@responderja.pt`, não Gmail). Em alternativa, verificar o domínio `responderja.pt` no Business Manager (registo DNS ou ficheiro).
   - Costuma demorar de 2 a vários dias; o estado vê-se no Security Centre.
2. **App Review → Permissions and Features**: pedir **Advanced Access** para `pages_show_list`, `pages_read_engagement`, `pages_read_user_content` e `pages_manage_engagement`.
3. Para cada permissão, gravar um vídeo do fluxo: ligar o Facebook, sincronizar, gerar a resposta e publicá-la. Explicar que a permissão serve para responder às reviews da própria página.
4. Depois de aprovada, pôr a app em **Live** e criar `FACEBOOK_REVIEWS_ENABLED=true` na Vercel, seguido de Redeploy.
5. Atualizar a landing page e os planos: o Facebook passa a ter ligação direta.

## Comentários do Instagram e do Facebook (RJ-16.2, 21/12/2026)

A mesma ligação do Facebook passa a ler e responder aos comentários das publicações da página e da conta profissional do Instagram ligada a essa página.

1. Na app da Meta (developers.facebook.com → a tua app → Casos de uso), acrescentar as permissões `instagram_basic` e `instagram_manage_comments` (as do Facebook já lá estão).
2. A conta do Instagram tem de ser profissional e estar ligada à página do Facebook (nas definições da página → Instagram).
3. Quem já ligou o Facebook antes tem de **ligar outra vez** (Plataformas → Facebook) para aceitar as permissões novas. Sem isso, as recomendações e os comentários do Facebook continuam a entrar, mas os do Instagram não.
4. Para o App Review da Meta, o vídeo tem de mostrar também: comentário do Instagram na Caixa de entrada → «Responder com IA» → «Responder no Instagram».
