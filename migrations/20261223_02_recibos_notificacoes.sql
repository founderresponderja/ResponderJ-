-- Notificações aceites pela Expo de que ainda não se sabe se a Google ou a Apple as entregaram. A linha sai quando chega o
-- recibo, ou ao fim de um dia: a Expo não os guarda mais tempo (server/services/push-service.ts).
CREATE TABLE IF NOT EXISTS push_receipts (
  ticket_id text PRIMARY KEY,
  token text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
