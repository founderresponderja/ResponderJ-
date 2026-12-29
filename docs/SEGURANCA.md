# Segurança do código

Regras para quem muda este repositório. Cada uma tem um teste que falha se for esquecida.

| Regra | Onde | Teste |
|---|---|---|
| Texto escrito por outras pessoas (avaliações, reclamações, reportes) segue para a IA com `untrusted()` e as instruções levam `UNTRUSTED_RULE`. O nome de quem escreve passa por `safePersonName()`. | `server/services/untrusted-text.ts` | `ataques-recentes` |
| A IA sugere, uma pessoa aceita. Nada do que a IA escreve se publica, envia ou apaga sozinho. | `server/services/automation-service.ts`, `server/sofia/` | `sofia-logic` |
| De uma resposta sugerida saem as frases com sites, emails ou telefones que o negócio não indicou. É uma rede, não uma garantia: quem aceita a resposta lê-a primeiro. | `withoutForeignContacts()` | `ataques-recentes` |
| Uma sessão só serve se foi criada nos nossos sites ou nas apps. | `isSessionFromOurSite()` | `ataques-recentes` |
| Uma rota sem sessão que grave ou gaste tem um teto por visitante e outro para todos, na base de dados. | `spendDaily()` | `limites-por-dia`, `ataques-recentes` |
| Nenhum pacote corre código ao instalar. As ações do GitHub estão presas ao código exato. | `.npmrc`, `.github/workflows/` | `dependencias` |
| Nenhum ficheiro manda um editor ou um agente de IA correr código ao abrir a pasta (`.claude/settings.json`, `.vscode/tasks.json`, `.github/setup.js` e parecidos). | raiz do repositório | `ataques-recentes` |

Bibliotecas novas ou atualizadas: esperar 7 dias depois de a versão sair, exceto se corrigir uma falha que já está a ser explorada. Ver `DEPENDENCIAS.md`.
