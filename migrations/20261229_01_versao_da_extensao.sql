-- Versão da extensão de Chrome no último pedido, para a Sofia avisar quem tem uma sem correções de segurança.
ALTER TABLE extension_keys ADD COLUMN IF NOT EXISTS app_version text;
