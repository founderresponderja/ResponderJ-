# Redes sociais · fotos e vídeos (Social PR 1)

Maqueta aprovada a 07/12/2026 (`Responder-Ja-Social-PR1-fotos-videos.png`). O utilizador envia até 10 fotos ou 1 vídeo, escolhe as redes (todas ou algumas), e a IA escreve o texto a partir do que vê nos ficheiros e da ideia. Cada foto ou vídeo é cortado no formato de cada rede, no próprio browser.

## Decisões (Luís, 07/12/2026)
- **Armazenamento: Google Cloud Storage em Frankfurt (europe-west3)**, não Vercel Blob: no plano Hobby o Vercel Blob bloqueia quando passa o limite gratuito e só volta 30 dias depois (regra: nenhum serviço pode desligar a app). O Google Cloud é pós-pago e tem o orçamento só de alertas.
- **Limites:** fotos até 20 MB; vídeos até 3 minutos, reduzidos a 1080p no browser antes do envio (500 MB como teto técnico); até 10 fotos ou 1 vídeo por post.
- **Apagados ao fim de 30 dias** (regra do bucket, aplicada pela app). Os textos ficam em «Gerações anteriores».
- **Contagem:** 1 geração por pedido, com ou sem ficheiros, para todas as redes ou só uma. Cortar e descarregar não contam.
- **Cortes no browser** (biblioteca Mediabunny): sem serviço pago de vídeo.

## Como funciona
1. O browser mede o ficheiro; um vídeo acima de 1080p é reduzido.
2. `POST /api/social/media/upload-url` valida tipo, tamanho e duração e cria uma sessão de envio no Google Cloud Storage. O ficheiro vai **diretamente do browser para o Google** (a Vercel não o recebe: limite de 4,5 MB por pedido).
3. `POST /api/social/generate` recebe os nomes dos ficheiros, confirma que são da conta e que o envio terminou, e só depois conta a geração. O Gemini lê os ficheiros diretamente do armazenamento (`gs://`).
4. Os cortes por rede acontecem no browser ao descarregar. Ao reabrir uma geração anterior, os ficheiros são lidos com um endereço temporário de 15 minutos (`GET /api/social/media/url`).

Formatos: LinkedIn 1:1 · X 16:9 (vídeo até 2 min 20 s) · Instagram 4:5 (vídeo 9:16) · Facebook 4:5 · TikTok 9:16.

## Ligar (o Luís faz uma vez)
A zona de fotos e vídeos só aparece quando o armazenamento está configurado (`mediaEnabled` em `/api/social/usage`). Até lá, o módulo funciona como antes.

1. **Google Cloud console → Cloud Storage → Buckets → Criar** (no mesmo projeto da IA):
   - Nome: `responder-ja-social` (ou outro; tem de ser único no mundo).
   - Tipo de localização: **Região** → `europe-west3 (Frankfurt)`.
   - Classe: **Standard**. Acesso: **Impedir o acesso público** ligado; **Uniforme**.
2. No bucket criado → **Permissões → Conceder acesso**: a conta de serviço da IA (o `client_email` de `GOOGLE_SERVICE_ACCOUNT_JSON`) com a função **Administrador do Storage** (*Storage Admin*), só neste bucket. A app usa-a para aplicar o CORS (envio a partir de www.responderja.pt) e a regra dos 30 dias.
3. **Vercel → Settings → Environment Variables** (Production): `SOCIAL_MEDIA_BUCKET` = o nome do bucket. **Redeploy**.
4. Antes de ligar: atualizar a Política de Privacidade (fotos e vídeos guardados no Google Cloud, UE, 30 dias).

Custo de referência: armazenamento Standard em Frankfurt a 0,023 USD por GB por mês; com o apagamento aos 30 dias, um mês cheio de vídeos de 500 MB no plano Agência (200 gerações) seria cerca de 2,30 USD.

## Ficheiros
`shared/social-media.ts` (regras e cortes) · `server/services/social-media-store.ts` (Google Cloud Storage) · `server/routes/social.ts` · `utils/social-media-client.ts` (browser) · `components/SocialMediaPicker.tsx`, `SocialMediaPreview.tsx`, `SocialCropDialog.tsx` · `tests/social-media.test.ts`.

## Vídeo com IA (Veo) — decisões do Luís a 09/12/2026

- Modelo Veo 3.1 Fast (`veo-3.1-fast-generate-001`; muda com `SOCIAL_VIDEO_MODEL`). ~1,50 USD por vídeo.
- 1 vídeo = 5 gerações. Só Profissional (4 vídeos por mês) e Agência (15). Um vídeo falhado não gasta.
- ~15 s numa só cena: clipe de 8 s + extensão de 7 s, 720p, som ambiente sem voz. 9:16 (Reels, TikTok) ou 16:9.
- Instagram, TikTok e Facebook. Fica no bucket 30 dias e aparece também em «Imagens».
- Liga-se sozinho quando o bucket estiver ligado (`SOCIAL_MEDIA_BUCKET`) e a IA for o Agent Platform.
- Região do Veo: `SOCIAL_VIDEO_LOCATION` (por omissão `us-central1`, onde o Veo existe). O vídeo é feito
  nessa região e gravado no bucket na UE.

Como funciona: `POST /api/social/video` reserva o vídeo e pede o clipe; o ecrã pergunta
`GET /api/social/video/:id` de 10 em 10 s e o servidor avança as partes no Google (só um pedido
consegue pedir a extensão). Ficheiros: `shared/social-video.ts`, `server/services/social-video-logic.ts`,
`components/SocialVideoPanel.tsx`. Testes: `tests/social-video.test.ts`, `tests/social-video-sql.test.ts`.
