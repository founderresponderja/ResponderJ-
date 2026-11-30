-- Módulo Social: perfil de redes sociais. establishment_id NULL = perfil base da conta
-- (Agência ou negócio único); com negócio = só os campos personalizados desse negócio.
CREATE TABLE IF NOT EXISTS social_profiles (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  establishment_id integer REFERENCES establishments (id) ON DELETE CASCADE,
  fields jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT social_profiles_owner_uniq UNIQUE NULLS NOT DISTINCT (user_id, establishment_id)
);
