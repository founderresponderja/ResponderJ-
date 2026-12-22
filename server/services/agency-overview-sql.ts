// Quadro da Agência e PDF mensal de cada cliente ($1 = dono; $2 = início da semana). As mesmas contas do relatório
// semanal: «pendente» é a avaliação sem resposta publicada, aqui ou na própria plataforma. Até 22/12/2026 contava as de
// 3 estrelas, e a média contava como zero as recomendações sem estrelas (sem nenhuma com estrelas, a média é null). Sem ligação à base, para o teste a correr em Postgres.
export const AGENCY_OVERVIEW_SQL = `
  SELECT e.id AS "clientId", e.name AS "clientName", e.logo_url AS "logoUrl",
         COUNT(r.id) FILTER (WHERE r.external_response_text IS NULL
           AND NOT EXISTS (SELECT 1 FROM responses p WHERE p.review_id = r.id AND p.is_published))::int AS "pendingReviews",
         ROUND(AVG(r.rating) FILTER (WHERE r.rating BETWEEN 1 AND 5), 2)::float8 AS "averageRating",
         (SELECT COUNT(*)::int FROM responses a JOIN reviews ar ON ar.id = a.review_id
           WHERE ar.establishment_id = e.id AND a.approved_at >= $2) AS "responsesThisWeek",
         (SELECT COALESCE(json_agg(DISTINCT c.platform), '[]'::json) FROM social_platform_connections c
           WHERE c.establishment_id = e.id AND c.user_id = e.user_id AND c.status = 'connected') AS "connectedPlatforms"
    FROM establishments e LEFT JOIN reviews r ON r.establishment_id = e.id AND r.kind = 'avaliacao'
   WHERE e.user_id = $1
   GROUP BY e.id ORDER BY e.id LIMIT 5`;
