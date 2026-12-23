# Limites da Vercel e arranque a frio (RJ-8.3)

A versão web corre na Vercel em plano **Hobby** (decisão: ficar no Hobby). Este documento junta os limites que afetam o Responder Já e o que o código faz para os respeitar.

## Arranque a frio ("cold start")

Quando uma função não recebe pedidos durante algum tempo, a Vercel desliga-a. O pedido seguinte tem de a arrancar de novo: carregar o código, ligar à base de dados e montar as rotas. Esse pedido demora mais (tipicamente 1 a 3 s).

O que o código faz:

- **Tempo de arranque registado.** Cada arranque escreve `[cold-start] app pronta em N ms` nos registos da Vercel (Logs → procurar `cold-start`).
- **Base de dados a acordar.** O Neon também adormece quando não há uso. A ligação inicial tenta duas vezes, com 0,8 s de intervalo.
- **Arranque falhado já não bloqueia a instância.** Antes, se o arranque falhasse uma vez, todos os pedidos seguintes dessa instância falhavam até a Vercel a reciclar. Agora o pedido falhado recebe `503` ("Serviço a arrancar…") e o seguinte tenta de novo.
- **Verificação de saúde.** `GET /api/health` responde sem montar a app. Devolve:
  - o estado da base de dados e o tempo que demorou;
  - se a app já arrancou e se a IA está configurada (sem dizer o projeto nem o modelo: o endereço é público).

  Num monitor externo, de 5 em 5 minutos, vigiar só a página inicial. O `/api/health` acorda a base de dados de cada vez: chamado de 5 em 5 minutos, gasta cerca de 180 horas de computação por mês, e o plano gratuito do Neon só tem 100. No máximo, de hora a hora.

## Tempo máximo por pedido

| Função | Limite (vercel.json) | Notas |
|---|---|---|
| `api/index.ts` (toda a API) | 120 s (era 60 s até 07/12/2026; subiu porque a IA demora mais a ler um vídeo de 3 minutos no Social; antes, 30 s até 19/11/2026) | Se passar, a Vercel corta e devolve `504` sem mensagem |
| `api/cron/sync-reviews.ts` | 300 s | Uma vez por dia; ver «Agendamento diário» |

Para nunca chegar ao corte, cada chamada externa tem um limite próprio:

| Chamada | Limite |
|---|---|
| Gemini, modelo principal | 17 s (`GEMINI_TIMEOUT_MS`) |
| Gemini, modelo de reserva | 9 s (`GEMINI_FALLBACK_TIMEOUT_MS`) |
| Sofia (assistente) | 20 s |
| Classificação de erros reportados | 10 s (se passar, fica com gravidade média) |
| Google Business Profile | 15 s por chamada |
| Facebook Graph | 15 s por chamada |
| Resend (email) | 10 s |
| Stripe | já tinha limite próprio em `billing.ts` |

Quando um limite é atingido, a pessoa recebe uma mensagem de erro clara e o caso fica no backoffice → Saúde técnica (RJ-8.2).

## Agendamento diário

Os passos correm por esta ordem. O prazo é a hora (em segundos desde o início) a partir da qual o passo não começa mais nada; o que já começou ainda acaba. Entre parênteses, o prazo nas noites de relatório semanal (segunda e terça).

| Passo | Prazo | O que não couber |
|---|---|---|
| Avisos do prazo legal das reclamações | 45 | sai na noite seguinte |
| Lembretes do Social | 60 | segunda passagem até aos 230 (210); depois disso perde-se, porque o lembrete é do próprio dia |
| Limpeza e contas inativas | 75 | noite seguinte |
| Sincronização, a começar pela ligação há mais tempo à espera | 160 (140) | noite seguinte. Uma ligação cortada a meio guarda o que leu, vai para o fim da fila e continua onde parou |
| Respostas automáticas e notificações | 190 (170) | noite seguinte |
| Plano Gratuito e teste mensal das reclamações | 205 (185) | noite seguinte |
| Emails de ciclo de vida | 220 (200) | noite seguinte |
| Relatório semanal, só segunda e terça | (250) | à terça, para quem não recebeu à segunda ou ficou por sincronizar |
| Teste mensal da visibilidade na IA, só nas outras noites | 285 | noite seguinte |

Quantas ligações ficaram para a noite seguinte e quantas deram erro: backoffice → Sincronizações (`pendingConnections` e `failedConnections` no registo). Se a função for cortada, a execução aparece lá como interrompida.

## Outros limites a ter presentes

- **Tamanho do pedido: 4,5 MB.** O reporte de erros aceita no máximo 2 imagens de 1 MB (cerca de 2,7 MB em base64). Não aumentar sem rever isto.
- **Cron no Hobby: 1 vez por dia.** É a passagem da noite, às 03:00 UTC (`crons`): lê todas as avaliações e trata dos emails, prazos e limpezas.
- **De hora a hora, das 8h às 22h de Lisboa** (`schedules`, em beta em todos os planos: https://vercel.com/docs/schedules). `api/schedules/hourly-reviews.ts` lê a página mais recente de cada ligação e envia o aviso no telemóvel. Os comentários das redes e as respostas automáticas ficam para a noite. Tem 180 s e deixa de começar ligações aos 120 s; as que não couberem ficam para a hora seguinte, a começar pelas que esperam há mais tempo. No Hobby, arranca até 15 minutos depois da hora e o máximo é de 5 000 execuções por mês (usamos 465). A função não tem endereço público e a Vercel pode entregar a mesma vez a dobrar: a segunda não faz nada. Se este agendamento parar, ou não chegar ao fim, a passagem da noite volta a enviar os avisos. Nas pré-visualizações dos pedidos de merge a Vercel deixa-o desligado.
- **Memória entre pedidos não é fiável.** Cada instância tem a sua memória e pode desaparecer a qualquer momento. Os limites de pedidos por IP (ex.: `/api/client-errors`) são por instância: servem para travar abusos, não são exatos. Tudo o que tem de durar vai para a base de dados.
- **Ligações à base de dados.** Cada instância abre no máximo 10 ligações (`DB_POOL_MAX`). Convém que o `DATABASE_URL` na Vercel seja o endereço **pooled** do Neon (tem `-pooler` no nome do servidor), para aguentar muitas instâncias ao mesmo tempo.
- **Tempo de computação no Hobby.** Há uma quota mensal de execução das funções. Ver em Vercel → Usage. Com o volume atual está muito longe do limite.

## Como verificar

1. Abrir `https://<domínio>/api/health` → deve mostrar `"status":"ok"`.
2. Em Vercel → Logs, procurar `cold-start`. Os valores devem ficar abaixo de 3000 ms.
3. Em Vercel → Settings → Environment Variables, confirmar que `DATABASE_URL` usa o endereço com `-pooler`.
