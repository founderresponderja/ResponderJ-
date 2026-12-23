# Dependências (RJ-6.4)

## Regras
- Antes de acrescentar uma biblioteca: confirmar que é mantida, que é muito usada e, de preferência, que não traz outras dependências (ex.: `qrcode-generator` em vez de `qrcode`, que trazia 30 pacotes).
- A verificação automática (`.github/workflows/ci.yml`) corre `npm audit --omit=dev --audit-level=high`: uma vulnerabilidade alta ou crítica nas dependências de produção bloqueia o merge.
- Não carregar código de CDNs externos no site. O `index.html` tinha um `importmap` com 43 pacotes servidos por esm.sh (restos do modelo inicial, incluindo pacotes de servidor como `express` e `stripe`); foi removido, porque o Vite já junta tudo no próprio site.

## Limpeza de 26/11/2026
- `npm audit fix`: 26 vulnerabilidades em produção (3 críticas, 12 altas, 11 moderadas) → 0.
- Removidas por não serem usadas: `@sendgrid/mail` (o email é pelo Resend), `archiver`, `connect-pg-simple`, `express-session`, `passport`, `passport-local` (o login é só Clerk desde a RJ-1.2) e `google-auth-library` (o `@google/genai` traz a sua). Menos 107 pacotes instalados.

## Limpeza de 22/12/2026
- **Instalar não corre código dos pacotes:** `ignore-scripts=true` no `.npmrc` (site e `mobile`). Nenhum pacote que usamos precisa dos scripts de instalação; se um novo precisar, corre-se só o dele, à mão, depois de o ler.
- Pacotes que ninguém usava: 676 → 643 instalados, sem versões mudadas.
- Ações do GitHub presas ao código exato (SHA), com a versão em comentário. Para atualizar: trocar os dois.
- 27 ficheiros e 32 endereços da API sem nenhum ecrã que os usasse.
- `es-toolkit` 1.45.1 → 1.54.0, a biblioteca que o `recharts` usa: aviso GHSA-mc5p-3gj7-h877. A função afetada (`compat/template`) não é usada aqui.

## O que fica
- `drizzle-kit` (só desenvolvimento, para gerar migrações) tem 4 avisos moderados no servidor de desenvolvimento do `esbuild` antigo que usa. Não vai para produção. A correção exige mudar de versão principal; rever quando o `drizzle-kit` atualizar.

## Acrescentadas
- `mediabunny` (07/12/2026, Social PR 1): reduzir e cortar vídeos no browser com WebCodecs (a placa gráfica do dispositivo), sem serviço pago de vídeo. Sem dependências, carregado só quando é preciso (ficheiro à parte). Licença MPL-2.0: usar sem alterar o código da biblioteca não obriga a abrir o código da app.
- `expo-image-picker`, `expo-image-manipulator` e `expo-video` (23/12/2026, só na app): galeria e câmara do sistema, cortar fotografias e mostrar vídeo. São da própria Expo, na versão do SDK, e trazem só mais um pacote (`expo-image-loader`).
