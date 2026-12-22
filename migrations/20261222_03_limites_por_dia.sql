-- Tetos diários (pedidos à IA, emails, envios de ficheiros). Na Vercel há várias instâncias e nenhuma vê a memória
-- das outras, por isso as contas fazem-se aqui. Só guarda números; a limpeza diária apaga-os ao fim de 40 dias.
CREATE TABLE IF NOT EXISTS daily_usage (
  day date NOT NULL,
  key text NOT NULL,
  used integer NOT NULL DEFAULT 0,
  PRIMARY KEY (day, key)
);
