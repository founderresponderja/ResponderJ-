-- Calendário do Social (maqueta aprovada a 21/12/2026): publicações agendadas e lembrete na manhã do dia.
-- O Responder Já ainda não publica sozinho: o lembrete (email e notificação) pede à pessoa que publique.
CREATE TABLE IF NOT EXISTS social_scheduled_posts (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  establishment_id integer REFERENCES establishments(id) ON DELETE SET NULL,
  platform text NOT NULL,
  text text NOT NULL,
  image_id integer REFERENCES social_images(id) ON DELETE SET NULL,
  scheduled_for timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'agendado',
  lang text NOT NULL DEFAULT 'pt',
  reminded_at timestamptz,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT social_scheduled_posts_status_check CHECK (status IN ('agendado', 'publicado', 'cancelado'))
);
CREATE INDEX IF NOT EXISTS social_scheduled_posts_user_when_idx ON social_scheduled_posts (user_id, scheduled_for);
-- O agendamento diário procura os de hoje ainda sem lembrete.
CREATE INDEX IF NOT EXISTS social_scheduled_posts_reminder_idx ON social_scheduled_posts (scheduled_for) WHERE status = 'agendado' AND reminded_at IS NULL;
