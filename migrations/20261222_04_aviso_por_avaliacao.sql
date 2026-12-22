-- Quando saiu o aviso no telemóvel desta avaliação: cada uma avisa uma só vez, por mais vezes que se sincronize por dia.
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS notified_at timestamptz;
