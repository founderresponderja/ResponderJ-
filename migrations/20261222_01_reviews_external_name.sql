-- 22/12/2026: nome completo da avaliação no Google (accounts/{conta}/locations/{local}/reviews/{avaliação}).
-- É o que a API do Google pede para publicar ou retirar uma resposta. external_id só guarda a última parte
-- e continua a ser o que evita avaliações repetidas. As avaliações já guardadas recebem o nome na sincronização seguinte.
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS external_name text;
