-- Perfil do negócio: site e palavras-chave em colunas próprias. Antes o ecrã guardava o site em
-- logo_url e as palavras-chave em platform_ids. Em 01/12/2026 nenhum negócio tinha valores nessas
-- colunas, por isso não há dados a mudar de sítio.
ALTER TABLE establishments ADD COLUMN IF NOT EXISTS website text;
ALTER TABLE establishments ADD COLUMN IF NOT EXISTS keywords jsonb;
