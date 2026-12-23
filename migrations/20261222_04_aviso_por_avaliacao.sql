-- Quando saiu o aviso no telemóvel desta avaliação: cada uma avisa uma só vez, por mais vezes que se sincronize por dia.
-- As que já existem ficam como avisadas: a passagem da noite já tratou delas.
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS notified_at timestamptz DEFAULT now();
ALTER TABLE reviews ALTER COLUMN notified_at DROP DEFAULT;
