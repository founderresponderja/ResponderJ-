# Responder Já

Gestão de reputação online com IA para negócios em Portugal, da suite Amplia. Responde a avaliações (Google, Facebook, TripAdvisor, Booking), trata reclamações (incluindo o Livro de Reclamações) e cria publicações para as redes sociais.

Produção: https://www.responderja.pt

## O que tem

- **Avaliações:** caixa de entrada única e respostas geradas pela IA no tom do negócio, com aprovação antes de publicar.
- **Reclamações:** resposta assistida e controlo de prazos (15 dias úteis no Livro de Reclamações).
- **Social:** textos por rede (LinkedIn, X, Instagram, Facebook, TikTok), hashtags e SEO, carrossel do Instagram, sugestões de música, tendências e vídeo com IA (Veo). Também fotos e vídeos enviados pelo cliente, guardados 30 dias num bucket do Google Cloud em Frankfurt.
- **Sofia:** assistente da app.
- **Planos e pagamentos:** Stripe (Gratuito, Essencial, Profissional e Agência). A conta Stripe é partilhada com outros produtos: uma subscrição criada à mão no painel precisa dos metadados `app=responderja`, `userId` (número da conta) e `planId` (`starter`, `pro` ou `agency`); sem a marca é ignorada.
- **App móvel:** Expo, em `mobile/` (ver `docs/APPS.md`).

## Tecnologia

| Parte | O que se usa |
|---|---|
| Interface | React + Vite + Tailwind (raiz do repositório: `App.tsx`, `components/`) |
| Servidor | Express em funções da Vercel (`api/index.ts`, `server/`) |
| Base de dados | Postgres na Neon, com Drizzle (`shared/schema.ts`, `migrations/`) |
| Contas | Clerk |
| IA | Gemini e Veo na Google Agent Platform, em pós-pago (`docs/IA-AGENT-PLATFORM.md`) |
| Email | Resend |
| Alojamento | Vercel (plano Hobby) |

## Trabalhar no projeto

Precisa de Node.js 22 ou mais recente.

```bash
npm install
npm run dev                  # só a interface, em http://localhost:3000
npm test                     # testes (node:test)
npm run typecheck            # verificação de tipos (tsc)
npm run lint:a11y            # regras de acessibilidade dos ecrãs
```

Em local só corre a interface: não há servidor da API e os pedidos a `/api` não respondem. A API testa-se na pré-visualização que a Vercel cria para cada PR. `.env.example` lista as variáveis que a Vercel precisa, com exemplos.

`npm run build` corre as migrações da base de dados antes de compilar. Não o use com uma `DATABASE_URL` de produção no seu computador. Depois de um `vite build` local, reponha a pasta `public/` com `git checkout -- public/`.

## Como as mudanças chegam a produção

1. Ramo novo e pull request no GitHub.
2. O teste automático «Testes e compilação» tem de passar (`.github/workflows`).
3. Revisão do PR.
4. Squash-merge no `main`. A Vercel publica sozinha e cria uma pré-visualização para cada PR.

## Documentação

Em `docs/`:

| Ficheiro | Assunto |
|---|---|
| `IA-AGENT-PLATFORM.md` | Credenciais da IA e controlo de custos |
| `SOCIAL-FOTOS-VIDEOS.md` | Fotos, vídeos e bucket do Social |
| `SOFIA.md` | Assistente Sofia |
| `APPS.md` | App móvel (Expo, TestFlight, Google Play) |
| `FACEBOOK-SETUP.md` | Ligação ao Facebook e Instagram |
| `MIGRATIONS.md` | Migrações da base de dados |
| `RETENCAO-DE-DADOS.md` | Quanto tempo se guardam os dados |
| `LIMITES-VERCEL.md` | Limites do plano Hobby |
| `ERROS-POR-EMAIL.md` | Avisos de erro por email |
| `EMAIL-CONTACTO.md` | Endereços de email da marca |
| `DEPENDENCIAS.md` | Dependências retiradas e porquê |
| `LIMPEZA-ANTES-DO-LANCAMENTO.md` | O que limpar antes do lançamento |

## Segredos

Nenhuma chave secreta vai para o repositório nem para o código do browser. Só a chave pública de propósito (`VITE_CLERK_PUBLISHABLE_KEY`) chega ao browser. Os valores estão nas variáveis da Vercel. `.env.example` só tem nomes e exemplos.
