-- RJ-11.4: telemóveis que recebem notificações de novas avaliações (token do Expo).
-- Uma linha por telemóvel; apagar a conta apaga os tokens; um token que o Expo diz já não existir é apagado.
CREATE TABLE IF NOT EXISTS push_tokens (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  platform text,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS push_tokens_user_idx ON push_tokens (user_id);
