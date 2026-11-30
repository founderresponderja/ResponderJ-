-- Módulo Social: gerações de textos e imagens (limite mensal por plano e histórico de rascunhos).
CREATE TABLE IF NOT EXISTS social_generations (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  kind text NOT NULL,
  idea text,
  tone text,
  language text,
  result jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS social_generations_user_created_idx ON social_generations (user_id, created_at);
