-- RJ-16.2 (maqueta aprovada a 21/12/2026): comentários do Instagram e do Facebook na Caixa de entrada.
-- kind distingue avaliações de comentários; post_context guarda a publicação onde o comentário foi feito.
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'avaliacao';
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS post_context jsonb;
DO $$ BEGIN
  ALTER TABLE reviews ADD CONSTRAINT reviews_kind_check CHECK (kind IN ('avaliacao', 'comentario'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
