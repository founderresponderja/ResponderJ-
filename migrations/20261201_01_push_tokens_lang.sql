-- Notificações no idioma do telemóvel: a app envia a língua (pt, en ou es) quando regista o token.
ALTER TABLE push_tokens ADD COLUMN IF NOT EXISTS lang text NOT NULL DEFAULT 'pt';
