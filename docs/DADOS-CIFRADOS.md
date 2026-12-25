# Dados cifrados na base de dados

| O quê | Como | Onde |
|---|---|---|
| Chaves de acesso ao Google e ao Facebook | AES-256-GCM, uma chave derivada por valor | `server/encryption.ts` |
| Reclamações: remetente, assunto, texto, resposta, nome, email e morada do consumidor | AES-256-GCM, coluna `encryptedText` | `shared/encrypted-text.ts` |
| Reportes de erros: assunto, descrição, resumo e razão da IA, imagens e nomes dos ficheiros | AES-256-GCM, coluna `encryptedText` | `shared/encrypted-text.ts` |

O número da reclamação, as datas e o estado ficam em claro: servem para detetar repetidas e enviar os avisos de prazo.
O NIF não é pedido nem guardado pela app. Se um dia for, a coluna passa primeiro a `encryptedText`.

## Regras
- **A `ENCRYPTION_KEY` não se pode perder nem mudar sem converter os dados.** Sem ela, as reclamações deixam de se poder ler, e não há forma de as recuperar. Guardar uma cópia num gestor de palavras-passe.
- Ler e gravar estas colunas só pelo Drizzle. SQL escrito à mão vê o texto cifrado e não pode procurar nele.
- Se um valor não abrir, a app dá erro em vez de mostrar um campo vazio.
- Coluna nova cifrada: `encryptedText("coluna", "tabela.coluna")` no schema e a mesma coluna em `SEALED_COLUMNS` (`server/services/seal-old-data.ts`). O que já existir em claro continua a ler-se e é convertido no agendamento da noite.
- Voltar a uma versão da app anterior a esta mostra o texto cifrado: nesse caso, corrigir para a frente.

## O que isto protege e o que não protege
Protege contra quem obtenha uma cópia da base de dados ou o acesso a ela. Não protege contra quem entre na aplicação com uma conta válida, nem contra quem tenha também as variáveis de ambiente.

Limites conhecidos:
- O email de quem reporta, as notas internas, a mensagem de resolução enviada ao cliente e os dados das contas continuam em claro.
- As cópias de recuperação anteriores à conversão mantêm o texto em claro até expirarem (hoje, 6 horas).
- A assinatura inclui a coluna, não a linha: quem consiga escrever na base de dados pode copiar um valor cifrado para outra linha.
