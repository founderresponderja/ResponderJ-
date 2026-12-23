# Apps Responder Já (iPhone e Android): decisões e plano

Atualizado a 25/11/2026. Tarefas no Notion: RJ-10.x (contas das lojas), RJ-11.x (apps), RJ-12.x (testes e publicação). Lançamento previsto das apps: 08/02/2027 (cronograma de 25/11/2026).

## Decisões
| Decisão | Data | Porquê |
|---|---|---|
| Contas das lojas em **nome individual** (empresário em nome individual, sem NIPC) — RJ-10.1 | 24/11/2026 | Fiscalmente mais favorável no arranque. Muda-se para empresa mais tarde; o Google permite converter a conta pessoal em conta de organização. |
| Tecnologia: **Expo (React Native)** — RJ-11.1 | 25/11/2026 | A mesma linguagem do site e do The Playroom; compila na nuvem (sem Mac); login do Clerk com SDK oficial; evita o risco de rejeição da Apple de uma app que é só o site numa moldura (regra 4.2). Afastadas: React Native sem Expo, Capacitor, Flutter, nativas (Swift e Kotlin), PWA (só como complemento). |
| **Identidade visual igual à do site**, incluindo o tipo de letra Max | 25/11/2026 | Quem usa o site reconhece a app. |
| **Sem pagamentos dentro da app** | 25/11/2026 | Os planos compram-se na web (Stripe). Com conta pessoal, o Google Play só mostra a morada completa do programador se a app vender na loja. |

## Consequências da conta em nome individual
- **Google Play:** uma conta pessoal nova tem de fazer um teste fechado com pelo menos 12 testers inscritos durante 14 dias seguidos antes de publicar (RJ-10.4). Convidar 15 a 20 pessoas, porque se alguém sair a contagem recomeça.
- **Google Play:** mostra publicamente o nome legal, o país e o email de programador.
- **Apple:** a app aparece com o nome legal do Luís como vendedor.

## Arquitetura
- Pasta `mobile/` neste repositório, com projeto e dependências próprios. Excluída da compilação do site (`tsconfig.json`) e da Vercel (`.vercelignore`).
- **Servidor:** o mesmo da web (`https://www.responderja.pt/api`). O `requireAuth` (`server/auth.ts`) já aceita o token do Clerk em `Authorization: Bearer …`, por isso a app não precisa de rotas novas para começar.
- **Login:** Clerk com o SDK para Expo (`@clerk/expo` 4.x), mesma instância de produção do site. Ecrã próprio (como na maqueta): email com código, ou «Entrar com palavra-passe»; no Android também com Google. Se o email não tem conta, pede palavra-passe (obrigatória nesta instância) e confirma o email com código. Quando o Clerk pede mais um passo, a app pede-o: código por email (primeira vez num telemóvel, com palavra-passe) ou código da aplicação de autenticação, ou de reserva (contas com dois passos). Regras em `mobile/src/lib/entrada.ts`.
- **Estilos:** `mobile/src/theme.ts` com as mesmas cores de `tailwind.config.cjs` (Petróleo, Pedra e Ouro) e estilos do próprio React Native. O NativeWind ficou de fora na RJ-11.2: é mais uma peça a manter e a compatibilidade com o Expo 58 não estava garantida. Se o site mudar uma cor, muda-se também em `theme.ts`.
- **Apagar conta dentro da app** (obrigatório na Apple): usa a rota existente `POST /api/account/delete`.
- **Notificações push** (RJ-11.4): Expo Notifications; precisa de uma rota nova para guardar o token do telemóvel.

## Ecrãs da primeira versão (maquetas aprovadas pelo Luís a 25/11/2026)
1. Entrar / criar conta (Clerk)
2. Caixa de entrada: lista de avaliações, filtros, puxar para atualizar
3. Avaliação: gerar resposta com IA, editar, aprovar e publicar (ou modo assistido: copiar, abrir a plataforma, "Já publiquei")
4. Plataformas: estado das ligações (só leitura; ligar contas continua na web)
5. Definições: conta, negócio, notificações, apagar conta
6. Planos: informação e link para a web (sem pagamentos na app)

Barra de baixo com 3 separadores: Caixa de entrada, Plataformas e Definições. Planos fica dentro de Definições.

## Decisão de 26/11/2026: app completa, sem abrir o site
- **Nível 1 (agora):** a app nunca abre o site do Responder Já. Ligar plataformas, conta e planos ficam dentro da app; as avaliações ficam guardadas no telemóvel para abrir sem internet; respostas escritas sem rede seguem quando a rede voltar. A app continua a usar o servidor do Responder Já (a mesma conta do site). Ligar Google/Facebook mostra a página de login deles numa janela dentro da app (regra do Google e da Meta).
- **Planos:** só informação na app (plano atual e planos disponíveis). A compra e a mudança de plano fazem-se no site, no computador. Sem compras dentro da app.
- **Nível 2 (versão 2.0):** servidor próprio para as apps, à parte do site, e erros das apps separados no separador "Saúde da app" do super administrador (origem e versão da app). Tarefa própria no Notion.
- **Rejeitado:** app sem servidor nenhum (chaves dentro da app, créditos sem controlo, sem sincronização automática, sem equipa da Agência).

## Login com Google na app
- Endereço de regresso autorizado no Clerk (produção): `responderja://sso-callback`.
- **Só no Android** (decisão de 22/12/2026, opção A). A Apple só aceita o Google ao lado de «Iniciar sessão com a Apple»; sem os dois, não há nada a configurar na Apple. Quem criou a conta com o Google entra no iPhone com o mesmo email e um código.
- «Termos» e «Política de privacidade» abrem a página do site numa janela dentro da app: são as únicas páginas do site que a app abre.

## Conta para quem revê a app nas lojas
Quem revê a app não recebe emails nossos. Antes de enviar para a App Store ou para o Google Play:
1. Criar uma conta de demonstração com palavra-passe e dados inventados.
2. No Clerk, nessa conta e só nessa, dispensar a confirmação de aparelho novo (`bypass_client_trust` a `true`). Sem isso, um telemóvel novo pede sempre um código por email.
3. Escrever o email e a palavra-passe nas notas para a revisão de cada loja (nunca neste repositório, que é público).
4. Depois da aprovação, mudar a palavra-passe e voltar a pôr `bypass_client_trust` a `false`.

## Recursos
- Tipo de letra Max em OTF: `mobile/assets/fonts/Max-Regular.otf` (recebido a 25/11/2026). Não tem o símbolo €.
- Ícones de 1024×1024 px: `mobile/assets/images/icon.png` (fundo petróleo) e `adaptive-icon.png` (Android, fundo transparente). Original em `icon.svg`.
- Ecrã de arranque: ícone sobre o fundo `#F4F1EC` (Pedra 100).

## Antes de testar num telemóvel (Luís, nas consolas)
- **Clerk → Native applications:** ligar a *Native API* da instância de produção. Hoje está desligada e, sem ela, o login na app não funciona.
- **Sign in with Apple (regra 4.8 da Apple):** não é preciso, porque a app no iPhone não tem "Continuar com Google" (ver «Login com Google na app»).

## Ordem de trabalho
1. RJ-10.2 e RJ-10.3: o Luís cria as contas Apple Developer (99 USD por ano) e Google Play Console (25 USD, pagamento único). A verificação de identidade pode demorar dias.
2. RJ-11.2: base da app (projeto Expo, login Clerk, ligação à API, cores e tipo de letra). **Precisa de uma sessão com instalação de pacotes** (npm).
3. RJ-11.3: ecrãs principais.
4. RJ-11.4: notificações push e links diretos.
5. RJ-11.5: regras das lojas (apagar conta, fichas de privacidade, sem pagamentos na app).
6. RJ-10.4 + RJ-12.1: teste fechado do Google (12 testers, 14 dias) e TestFlight da Apple.
7. RJ-12.2: fichas das lojas (imagens e textos PT/EN), submissão e revisão.

## Estado a 30/11/2026 (RJ-11.3, 11.5 e 11.6)
- **Caixa de entrada:** avaliações de todos os negócios da conta, filtros (Por responder, Todas, Respondidas), puxar para atualizar, mais avaliações ao chegar ao fim.
- **Avaliação** (`src/app/review/[id].tsx`): gerar com IA, editar, refazer, aprovar (gasta 1 resposta, com confirmação) e publicar no Google/Facebook; TripAdvisor, Booking e manuais em modo assistido (copiar, abrir a plataforma, «Já publiquei»). Mesmas regras do site (`mobile/src/lib/inbox.ts`, testadas contra `shared/publish-modes.ts`).
- **Plataformas:** estado de cada ligação; ligar o Google e o Facebook numa janela do navegador do sistema; sincronizar e desligar na app. Se a conta Google tiver vários locais, escolhe-se em `src/app/escolher-local.tsx`. As plataformas sem ligação direta abrem «Escrever uma avaliação». «Redes sociais» diz como se publica até cada rede aprovar a app. Com o Google ligado, importa logo as avaliações, como no site.
- **Redes sociais:** fotografias ou vídeo da galeria ou da câmara (`src/components/fotos-videos.tsx`; a fotografia é refeita no telemóvel, sem o sítio onde foi tirada), redes à escolha, imagem, carrossel e vídeo com IA, partilhar e guardar na galeria. Regras em `src/lib/social-media.ts`, comparadas com as do site em `tests/app-social.test.ts`.
- **Definições:** plano e respostas do mês (só consulta, sem pagamentos; uma conta de administração não tem plano), terminar sessão e **apagar a conta** dentro da app (`POST /api/account/delete`, com o email como confirmação).
- **Acessibilidade:** rótulos para o leitor de ecrã (estrelas ditas «4 de 5 estrelas»), papéis de botão/separador/cabeçalho, avisos anunciados, alvos de toque de 44–48 pt, texto que acompanha o tamanho de letra do sistema.
- Nova dependência: `expo-clipboard` (copiar a resposta no modo assistido). Precisa de nova compilação de teste (EAS).
- **Notificações (RJ-11.4):** interruptor em Definições → Notificações. O servidor envia uma notificação por conta depois da sincronização de hora a hora (8h às 22h de Lisboa) quando chegam avaliações por responder. Cada avaliação avisa uma só vez (`reviews.notified_at`); as antigas, da primeira importação, e as escritas à mão não avisam. As que chegam de noite avisam às 8h. Tocar abre a Caixa de entrada. Tabela `push_tokens`; envio pelo serviço Expo Push (`server/services/push-service.ts`).
  - Para funcionar no telemóvel: Android precisa das credenciais FCM (Firebase) carregadas no EAS; iPhone precisa da chave APNs, que o EAS cria com a conta Apple Developer (RJ-10.2).
- **Falta:** guardar avaliações no telemóvel para abrir sem rede.

## iPhone: compilar e enviar para o TestFlight (sem Mac)

Workflow **«Apps - iOS para o TestFlight»** (`.github/workflows/ios-testflight.yml`), corrido à mão em GitHub → Actions → «Run workflow».

- **Segredos do GitHub:** `EXPO_TOKEN`, `ASC_API_KEY_P8` (conteúdo do ficheiro `.p8` da chave «Expo EAS», função Admin), `ASC_KEY_ID`, `ASC_ISSUER_ID`, `APPLE_TEAM_ID`. A chave é escrita fora do repositório e apagada no fim.
- **1.ª vez:** o EAS regista `pt.responderja.app` na Apple e cria o certificado e o perfil de distribuição (guardados no Expo). Se a app ainda não existir no App Store Connect, o workflow para com o aviso «Falta criar a app»: criar em App Store Connect → Apps → «+» → «Nova app» com o ID do pacote `pt.responderja.app` e correr outra vez.
- **Número da app (`ascAppId`):** o workflow procura-o na Apple (`mobile/scripts/asc.mjs`); não fica no repositório.
- **Notificações no iPhone:** o workflow não cria a chave APNs (a Apple não deixa criá-la com a chave da API). Criar à mão em developer.apple.com → Keys e carregar no expo.dev → Credentials quando as notificações forem testadas no iPhone.

## Notificações no Android: Firebase (uma vez)

Sem isto a app funciona, mas não recebe avisos. Nada entra no repositório, que é público: o `.gitignore` recusa os dois ficheiros.

1. **Firebase Console:** criar o projeto, adicionar uma app **Android** com o nome do pacote `pt.responderja.app` e descarregar o `google-services.json`. Os passos seguintes do assistente não são precisos.
2. **Firebase Console → Configurações do projeto → Contas de serviço:** gerar uma chave privada nova. É um segredo: só vai para a Expo e depois apaga-se do computador.
3. **expo.dev → projeto → Project settings → Credentials → Android → `pt.responderja.app`:** Service credentials → FCM V1 service account key → «Add a service account key» → ficheiro do passo 2.
4. **expo.dev → projeto → Project settings → Environment variables → «Add Variables»:** nome `GOOGLE_SERVICES_JSON`, tipo ficheiro, o `google-services.json` do passo 1, visibilidade «Secret», ambientes `preview` e `production`.
5. Compilar uma versão nova. O `mobile/app.config.js` liga o ficheiro à app; sem a variável, a app compila como antes.
