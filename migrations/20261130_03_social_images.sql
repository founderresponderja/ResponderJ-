-- Módulo Social: imagens geradas guardadas no servidor (antes iam em base64 dentro da resposta JSON).
-- O ecrã recebe só um endereço assinado (/api/social/images/<id>?u=&e=&s=). Inclui o texto alternativo.
CREATE TABLE IF NOT EXISTS social_images (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  generation_id integer REFERENCES social_generations (id) ON DELETE SET NULL,
  mime text NOT NULL,
  data bytea NOT NULL,
  alt_text text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS social_images_user_created_idx ON social_images (user_id, created_at);
