-- Problemas de saúde de que a administração já foi avisada: cada um avisa uma só vez enquanto durar. Quando se resolve, a
-- linha sai, e se voltar a acontecer avisa outra vez (server/services/health-service.ts).
CREATE TABLE IF NOT EXISTS operator_alerts (
  key text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);
