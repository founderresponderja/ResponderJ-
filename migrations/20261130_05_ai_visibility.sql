-- RJ-16.4 «Visibilidade na IA» (maqueta aprovada a 30/11/2026, só Gemini): o negócio aparece quando
-- alguém pergunta à IA da Google? Perguntas por negócio (até 3) e um teste por mês.
CREATE TABLE IF NOT EXISTS ai_visibility_settings (
  establishment_id integer PRIMARY KEY REFERENCES establishments (id) ON DELETE CASCADE,
  city text,
  questions jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ai_visibility_runs (
  id serial PRIMARY KEY,
  establishment_id integer NOT NULL REFERENCES establishments (id) ON DELETE CASCADE,
  period date NOT NULL,            -- 1.º dia do mês do teste
  results jsonb NOT NULL,          -- [{ question, appears, position, excerpt }]
  model text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (establishment_id, period)
);
CREATE INDEX IF NOT EXISTS ai_visibility_runs_est_idx ON ai_visibility_runs (establishment_id, period DESC);
