-- Chaves da extensão e telemóveis registados por um membro da equipa: guarda-se quem foi.
-- Deixam de funcionar quando o membro é suspenso ou sai.
ALTER TABLE extension_keys ADD COLUMN IF NOT EXISTS member_id integer REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE push_tokens ADD COLUMN IF NOT EXISTS member_id integer REFERENCES users(id) ON DELETE CASCADE;
