// Calendário do módulo Social (maqueta aprovada a 21/12/2026): publicações agendadas e lembretes.
// Por agora o Responder Já não publica sozinho (falta a aprovação da Meta e da Google): lembra a
// pessoa por email e notificação na manhã do dia (o agendamento diário da Vercel Hobby corre às 03:00 UTC).
// Só lógica pura, usada pelo servidor, pelo site e pelos testes (tests/social-agenda.test.ts).

export const SCHEDULE_PLATFORMS = ["linkedin", "twitter", "instagram", "facebook", "tiktok"] as const;
export type SchedulePlatform = (typeof SCHEDULE_PLATFORMS)[number];
export type ScheduleStatus = "agendado" | "publicado" | "cancelado";
export type ScheduleLang = "pt" | "en" | "es";

export const SCHEDULE_LIMITS = { maxText: 5000, maxDaysAhead: 366, maxPerUser: 200 } as const;
/** O dia do lembrete é contado em Lisboa (os negócios do piloto são em Portugal). */
export const SCHEDULE_TZ = "Europe/Lisbon";

export const PLATFORM_LABEL: Record<SchedulePlatform, string> = {
  linkedin: "LinkedIn", twitter: "X", instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok",
};

export type ScheduleInput = { platform: string; text: string; scheduledFor: string; imageUrl?: string | null; establishmentId?: number | null };
export type ScheduleValid = { platform: SchedulePlatform; text: string; scheduledFor: Date; imageUrl: string | null; establishmentId: number | null };

/** Só imagens da própria biblioteca (/api/social/images/<id>); outros endereços não se guardam. */
export const ownImageUrl = (v: unknown): string | null =>
  typeof v === "string" && /^\/api\/social\/images\/\d+$/.test(v) ? v : null;

/** Valida o pedido de agendamento. Devolve a mensagem de erro (em português: o servidor traduz) ou os dados. */
export function validateSchedule(input: Partial<ScheduleInput> | null | undefined, now = new Date()): { error: string } | { value: ScheduleValid } {
  const platform = String(input?.platform || "");
  if (!(SCHEDULE_PLATFORMS as readonly string[]).includes(platform)) return { error: "Escolha a rede social." };
  const text = String(input?.text || "").trim();
  if (!text) return { error: "Escreva o texto da publicação." };
  if (text.length > SCHEDULE_LIMITS.maxText) return { error: "O texto é demasiado longo." };
  const when = new Date(String(input?.scheduledFor || ""));
  if (Number.isNaN(when.getTime())) return { error: "Escolha o dia e a hora." };
  // Um minuto de folga: o relógio do browser e o do servidor nunca estão iguais.
  if (when.getTime() < now.getTime() - 60_000) return { error: "Escolha um dia e hora no futuro." };
  if (when.getTime() > now.getTime() + SCHEDULE_LIMITS.maxDaysAhead * 86_400_000) return { error: "Só pode agendar até um ano à frente." };
  const est = input?.establishmentId;
  const establishmentId = Number.isInteger(est) && (est as number) > 0 ? (est as number) : null;
  return { value: { platform: platform as SchedulePlatform, text, scheduledFor: when, imageUrl: ownImageUrl(input?.imageUrl), establishmentId } };
}

/** Dia (AAAA-MM-DD) de uma data em Lisboa. */
export function lisbonDay(d: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: SCHEDULE_TZ, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Hora (HH:MM) de uma data em Lisboa. */
export function lisbonTime(d: Date): string {
  return new Intl.DateTimeFormat("pt-PT", { timeZone: SCHEDULE_TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
}

/** O lembrete sai hoje? Só agendados, ainda sem lembrete, marcados para hoje (dia de Lisboa). */
export function reminderDue(post: { status: string; scheduledFor: Date; remindedAt: Date | null }, now = new Date()): boolean {
  return post.status === "agendado" && !post.remindedAt && lisbonDay(post.scheduledFor) === lisbonDay(now);
}

/**
 * Semanas do mês para o calendário (segunda a domingo), com os dias dos meses vizinhos a completar.
 * `month` vai de 1 a 12. Cada dia é «AAAA-MM-DD».
 */
export function monthGrid(year: number, month: number): { day: string; inMonth: boolean }[][] {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const offset = (first.getUTCDay() + 6) % 7; // segunda = 0
  const start = new Date(Date.UTC(year, month - 1, 1 - offset));
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const weeks = Math.ceil((offset + daysInMonth) / 7);
  const out: { day: string; inMonth: boolean }[][] = [];
  for (let w = 0; w < weeks; w++) {
    const row: { day: string; inMonth: boolean }[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(start.getTime() + (w * 7 + i) * 86_400_000);
      row.push({ day: d.toISOString().slice(0, 10), inMonth: d.getUTCMonth() === month - 1 });
    }
    out.push(row);
  }
  return out;
}

/** Limites do pedido ao servidor para um mês (com folga de uma semana de cada lado, para os dias vizinhos). */
export function monthRange(year: number, month: number): { from: string; to: string } {
  const from = new Date(Date.UTC(year, month - 1, 1 - 7));
  const to = new Date(Date.UTC(year, month, 1 + 7));
  return { from: from.toISOString(), to: to.toISOString() };
}

const REMINDER: Record<ScheduleLang, { title: (p: string, h: string) => string; body: (txt: string) => string; email: (p: string, h: string, txt: string, url: string) => string }> = {
  pt: {
    title: (p, h) => `Hoje às ${h}: publicar no ${p}`,
    body: (txt) => `«${txt}» Copie o texto e publique. Depois marque «Já publiquei» no calendário.`,
    email: (p, h, txt, url) => `Hoje às ${h} tem uma publicação agendada para o ${p}:\n\n«${txt}»\n\nCopie o texto, descarregue a imagem (se houver) e publique no ${p}. Depois marque «Já publiquei» no calendário:\n${url}`,
  },
  en: {
    title: (p, h) => `Today at ${h}: post on ${p}`,
    body: (txt) => `“${txt}” Copy the text and post it. Then mark it as posted in the calendar.`,
    email: (p, h, txt, url) => `You have a post scheduled for ${p} today at ${h}:\n\n“${txt}”\n\nCopy the text, download the image (if there is one) and post it on ${p}. Then mark it as posted in the calendar:\n${url}`,
  },
  es: {
    title: (p, h) => `Hoy a las ${h}: publicar en ${p}`,
    body: (txt) => `«${txt}» Copie el texto y publíquelo. Después márquelo como publicado en el calendario.`,
    email: (p, h, txt, url) => `Hoy a las ${h} tiene una publicación programada para ${p}:\n\n«${txt}»\n\nCopie el texto, descargue la imagen (si la hay) y publíquela en ${p}. Después márquela como publicada en el calendario:\n${url}`,
  },
};

const short = (txt: string, n: number) => (txt.length > n ? `${txt.slice(0, n - 1).trimEnd()}…` : txt);

/** Textos do lembrete (notificação e email), na língua guardada no agendamento. */
export function reminderContent(post: { platform: SchedulePlatform; text: string; scheduledFor: Date; lang: string }, baseUrl: string) {
  const lang: ScheduleLang = post.lang === "en" || post.lang === "es" ? post.lang : "pt";
  const tx = REMINDER[lang];
  const p = PLATFORM_LABEL[post.platform] || post.platform;
  const h = lisbonTime(post.scheduledFor);
  return {
    title: tx.title(p, h),
    body: tx.body(short(post.text, 80)),
    subject: tx.title(p, h),
    emailText: tx.email(p, h, short(post.text, 500), `${baseUrl.replace(/\/$/, "")}/?social=calendario`),
  };
}
