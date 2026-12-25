# Limpeza das contas antes do lançamento

No fim do piloto, antes de abrir o Responder Já ao público, saem as contas de teste e as do piloto (decisão de 25/12/2026). Apaga-se por lista, conta a conta, e nunca «todas menos estas»: entretanto pode ter-se registado um cliente verdadeiro.

**Antes de apagar uma conta do piloto:** avisar a pessoa com pelo menos 7 dias, dizer-lhe que pode exportar os dados em «Privacidade e dados», e perguntar se quer continuar como cliente. Quem quiser continuar fica.

**Ficam sempre:**
- o super administrador (`is_super_admin = true`);
- os operadores (`is_admin = true`);
- as 6 contas-sandbox (`is_sandbox = true`), usadas no "Ver como cliente";
- os clientes do piloto que queiram continuar.

**Saem:** as contas de teste e as do piloto confirmadas no passo 2, com os respetivos dados. As ligações entre tabelas (RJ-1.4) apagam em cascata os estabelecimentos, reviews, respostas, ligações a plataformas, movimentos de créditos e agências. No registo de ações do backoffice, o autor ou o cliente passa a vazio, mas a linha fica.

## 1. Ramo de segurança no Neon

No Neon: **Branches → Create branch** a partir de `main`, com o nome `antes-da-limpeza-AAAA-MM-DD`. Se algo correr mal, é por aqui que se recupera.

## 2. Ver o que vai ser apagado (só leitura)

No **SQL Editor** do Neon, com o ramo `main` selecionado:

```sql
SELECT u.id, u.email, u.subscription_plan, u.stripe_subscription_id IS NOT NULL AS paga_stripe,
       u.created_at::date AS criada, u.last_login_at::date AS ultimo_acesso,
       (SELECT count(*) FROM establishments e JOIN reviews r ON r.establishment_id = e.id WHERE e.user_id = u.id) AS avaliacoes
FROM users u
WHERE coalesce(u.is_admin, false) = false
  AND coalesce(u.is_super_admin, false) = false
  AND u.is_sandbox = false
ORDER BY u.created_at;
```

A lista junta contas de teste e clientes do piloto. Aponta o `id` de cada conta que sai. Na dúvida, a conta fica. **Se uma delas tiver `paga_stripe = true`, para:** essa subscrição tem de ser cancelada primeiro no Stripe.

## 3. Apagar

```sql
BEGIN;

-- Trocar o 0 pelos id apontados no passo 2, separados por vírgulas. Com 0 não apaga nada.
DELETE FROM users
WHERE id IN (0)
  AND coalesce(is_admin, false) = false
  AND coalesce(is_super_admin, false) = false
  AND is_sandbox = false
RETURNING id, email;

-- Verificar: saíram só as contas da lista.
SELECT id, email, is_super_admin, is_admin, is_sandbox FROM users ORDER BY is_super_admin DESC, is_admin DESC, email;

COMMIT;   -- ou ROLLBACK; se algo não estiver certo
```

## 4. Apagar as mesmas contas na Clerk

As contas de login vivem na Clerk e não são apagadas pelo SQL. No painel da Clerk, em **Users**, apaga cada email que apareceu no passo 3. Mantém os operadores e o super administrador. As sandboxes não existem na Clerk.

## 5. Confirmar

- Entrar no backoffice com o super administrador: em **Visão geral**, "Clientes" deve mostrar só os que ficaram.
- Abrir uma sandbox em **Ver como cliente** e confirmar que continua a funcionar.
