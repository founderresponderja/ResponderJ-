-- Reclamações (maqueta aprovada a 08/12/2026): ligação por regra no email do negócio, verificação
-- da origem, dados do consumidor lidos pela IA, envio da resposta com prova, carta e folha em papel.
ALTER TABLE complaints
  ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'reclamacao',
  ADD COLUMN IF NOT EXISTS origin_verified boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS consumer_name text,
  ADD COLUMN IF NOT EXISTS consumer_email text,
  ADD COLUMN IF NOT EXISTS consumer_address text,
  ADD COLUMN IF NOT EXISTS complaint_date date,
  ADD COLUMN IF NOT EXISTS extracted_at timestamptz,
  ADD COLUMN IF NOT EXISTS reply_channel text,
  ADD COLUMN IF NOT EXISTS reply_to text,
  ADD COLUMN IF NOT EXISTS reply_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS reply_email_id text,
  ADD COLUMN IF NOT EXISTS letter_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS platform_marked_at timestamptz,
  ADD COLUMN IF NOT EXISTS regulator_sent_at timestamptz;

ALTER TABLE establishments
  ADD COLUMN IF NOT EXISTS complaints_forward_code text,
  ADD COLUMN IF NOT EXISTS complaints_last_inbound_at timestamptz,
  ADD COLUMN IF NOT EXISTS complaints_test_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS complaints_test_received_at timestamptz;
