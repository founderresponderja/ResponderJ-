import { runHourlySync } from "../../server/services/hourly-sync.js";

/**
 * Agendamento de hora a hora (vercel.json → schedules, 8h às 22h de Lisboa). Não tem endereço público: com o
 * «schedule/v1beta», só o agendador da Vercel chama esta função, por isso não há segredo a conferir.
 * https://vercel.com/docs/schedules/handle-runs
 */
export async function POST(request: Request): Promise<Response> {
  if (request.headers.get("ce-type") !== "com.vercel.schedule.v1beta") return Response.json({ error: "Não é uma execução agendada." }, { status: 400 });
  const result = await runHourlySync();
  return Response.json(result, { status: result.ok ? 200 : 500 });
}
