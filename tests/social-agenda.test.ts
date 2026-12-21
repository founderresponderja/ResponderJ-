// Calendário do Social (maqueta aprovada a 21/12/2026): agendar publicações e lembrete na manhã do dia.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  SCHEDULE_LIMITS, imageIdFromUrl, lisbonDay, lisbonLocalToDate, lisbonTime, monthGrid, monthRange, reminderContent, reminderDue, reminderLate, toLisbonLocal, validateSchedule,
} from "../shared/social-schedule.ts";
import { MESSAGES } from "../server/i18n/messages.ts";

const now = new Date("2026-12-21T10:00:00Z");

test("valida o agendamento", () => {
  const ok = validateSchedule({ platform: "instagram", text: "  Menu de Ano Novo  ", scheduledFor: "2027-01-02T12:00:00Z" }, now);
  assert.ok("value" in ok);
  if ("value" in ok) { assert.equal(ok.value.text, "Menu de Ano Novo"); assert.equal(ok.value.imageId, null); assert.equal(ok.value.establishmentId, null); }
  const erro = (x: any) => ("error" in validateSchedule(x, now) ? (validateSchedule(x, now) as any).error : null);
  assert.equal(erro({ platform: "myspace", text: "a", scheduledFor: "2027-01-02T12:00:00Z" }), "Escolha a rede social.");
  assert.equal(erro({ platform: "instagram", text: "   ", scheduledFor: "2027-01-02T12:00:00Z" }), "Escreva o texto da publicação.");
  assert.equal(erro({ platform: "instagram", text: "x".repeat(SCHEDULE_LIMITS.maxText + 1), scheduledFor: "2027-01-02T12:00:00Z" }), "O texto é demasiado longo.");
  assert.equal(erro({ platform: "instagram", text: "a", scheduledFor: "amanhã" }), "Escolha o dia e a hora.");
  assert.equal(erro({ platform: "instagram", text: "a", scheduledFor: "2026-12-20T10:00:00Z" }), "Escolha um dia e hora no futuro.");
  assert.equal(erro({ platform: "instagram", text: "a", scheduledFor: "2028-02-01T10:00:00Z" }), "Só pode agendar até um ano à frente.");
  assert.equal(erro(null), "Escolha a rede social.");
});

test("todas as mensagens de erro do agendamento têm EN e ES", () => {
  const src = readFileSync(new URL("../shared/social-schedule.ts", import.meta.url), "utf8");
  const msgs = [...src.matchAll(/error: "([^"]+)"/g)].map((m) => m[1]);
  assert.ok(msgs.length >= 6);
  for (const m of msgs) assert.ok(MESSAGES[m], `sem tradução: ${m}`);
});

test("imagem: o id vem do endereço assinado que o ecrã tem (revisão do #191)", () => {
  // Formato real de signImageLink (server/services/social-media-logic.ts).
  assert.equal(imageIdFromUrl("/api/social/images/12?u=3&e=1767225600&s=abc-_DEF"), 12);
  assert.equal(imageIdFromUrl("/api/social/images/12"), 12);
  assert.equal(imageIdFromUrl("https://exemplo.pt/api/social/images/12"), null);
  assert.equal(imageIdFromUrl("blob:http://localhost/abc"), null);
  assert.equal(imageIdFromUrl("/api/social/images/0"), null);
  assert.equal(imageIdFromUrl(undefined), null);
  const src = readFileSync(new URL("../server/services/social-media-logic.ts", import.meta.url), "utf8");
  assert.match(src, /return `\/api\/social\/images\/\$\{id\}\?u=/); // se o formato mudar, este teste avisa
});

test("o campo «Dia e hora» é hora de Lisboa, seja qual for o fuso do computador (revisão do #191)", () => {
  assert.equal(lisbonLocalToDate("2027-01-02T12:00")!.toISOString(), "2027-01-02T12:00:00.000Z"); // inverno: UTC+0
  assert.equal(lisbonLocalToDate("2027-07-02T12:00")!.toISOString(), "2027-07-02T11:00:00.000Z"); // verão: UTC+1
  assert.equal(lisbonLocalToDate("amanhã"), null);
  assert.equal(toLisbonLocal(new Date("2027-07-02T11:00:00Z")), "2027-07-02T12:00");
  assert.equal(lisbonTime(lisbonLocalToDate("2027-07-02T12:00")!), "12:00");
});

test("a janela avisa quando o lembrete chega tarde (hoje ou antes das 4h)", () => {
  const n = new Date("2027-01-01T10:00:00Z");
  assert.equal(reminderLate(new Date("2027-01-01T18:00:00Z"), n), "today");
  assert.equal(reminderLate(lisbonLocalToDate("2027-01-05T01:30")!, n), "early");
  assert.equal(reminderLate(lisbonLocalToDate("2027-01-05T09:00")!, n), null);
});

test("agência: o calendário filtra pelo negócio escolhido", () => {
  const src = readFileSync(new URL("../server/routes/social.ts", import.meta.url), "utf8");
  assert.match(src, /scheduleScope\(req\.query\.establishmentId\)/);
  const painel = readFileSync(new URL("../components/SocialPage.tsx", import.meta.url), "utf8");
  assert.match(painel, /<SocialCalendarPanel [^>]*establishmentId=\{establishmentId\}/);
});

test("a notificação do lembrete abre Redes sociais na app", async () => {
  const { destinoDaNotificacao } = await import("../mobile/src/lib/push-destino.ts");
  assert.equal(destinoDaNotificacao({ screen: "social", scheduleId: 3 }), "/social");
  assert.equal(destinoDaNotificacao({ screen: "inbox", reviewId: 9 }), "/review/9");
});

test("dia e hora de Lisboa, com hora de verão", () => {
  assert.equal(lisbonDay(new Date("2027-07-01T23:30:00Z")), "2027-07-02"); // verão: UTC+1
  assert.equal(lisbonDay(new Date("2027-01-01T23:30:00Z")), "2027-01-01"); // inverno: UTC+0
  assert.equal(lisbonTime(new Date("2027-07-01T11:00:00Z")), "12:00");
  assert.equal(lisbonTime(new Date("2027-01-02T12:00:00Z")), "12:00");
});

test("o lembrete sai no dia (de Lisboa), uma vez, só para agendados", () => {
  const cron = new Date("2027-01-02T03:00:00Z");
  const post = { status: "agendado", scheduledFor: new Date("2027-01-02T12:00:00Z"), remindedAt: null };
  assert.equal(reminderDue(post, cron), true);
  assert.equal(reminderDue({ ...post, remindedAt: new Date() }, cron), false);
  assert.equal(reminderDue({ ...post, status: "cancelado" }, cron), false);
  assert.equal(reminderDue({ ...post, status: "publicado" }, cron), false);
  assert.equal(reminderDue({ ...post, scheduledFor: new Date("2027-01-03T12:00:00Z") }, cron), false); // amanhã
  // Verão: 00:30 de Lisboa de 2 de julho é 23:30 UTC de 1 de julho; o agendamento das 03:00 UTC de 2/7 apanha-o.
  assert.equal(reminderDue({ ...post, scheduledFor: new Date("2027-07-01T23:30:00Z") }, new Date("2027-07-02T03:00:00Z")), true);
});

test("semanas do mês de segunda a domingo", () => {
  const jan = monthGrid(2027, 1); // 1/1/2027 é sexta
  assert.equal(jan[0][0].day, "2026-12-28");
  assert.equal(jan[0][0].inMonth, false);
  assert.equal(jan[0][4].day, "2027-01-01");
  assert.ok(jan.every((w) => w.length === 7));
  assert.equal(jan.flat().filter((d) => d.inMonth).length, 31);
  const fev = monthGrid(2027, 2); // 1/2/2027 é segunda: 4 semanas certas
  assert.equal(fev.length, 4);
  const r = monthRange(2027, 1);
  assert.ok(r.from < "2027-01-01" && r.to > "2027-01-31");
});

test("textos do lembrete nas três línguas", () => {
  const post = { platform: "instagram" as const, text: "Começamos 2027 com um menu especial", scheduledFor: new Date("2027-01-02T12:00:00Z"), lang: "pt" };
  const pt = reminderContent(post, "https://www.responderja.pt/");
  assert.equal(pt.title, "Hoje às 12:00: publicar no Instagram");
  assert.match(pt.emailText, /https:\/\/www\.responderja\.pt\/\?social=calendario/);
  assert.match(reminderContent({ ...post, lang: "en" }, "x").title, /^Today at 12:00: post on Instagram$/);
  assert.match(reminderContent({ ...post, lang: "es" }, "x").title, /^Hoy a las 12:00: publicar en Instagram$/);
  assert.equal(reminderContent({ ...post, lang: "fr" }, "x").title, pt.title); // outra língua: português
  assert.ok(reminderContent({ ...post, text: "x".repeat(300) }, "x").body.length < 200);
});

test("a migração cria a tabela com os estados permitidos", () => {
  const sql = readFileSync(new URL("../migrations/20261221_01_social_scheduled_posts.sql", import.meta.url), "utf8");
  assert.match(sql, /CREATE TABLE IF NOT EXISTS social_scheduled_posts/);
  assert.match(sql, /CHECK \(status IN \('agendado', 'publicado', 'cancelado'\)\)/);
  assert.match(sql, /REFERENCES users\(id\) ON DELETE CASCADE/);
});

test("o agendamento diário envia os lembretes", () => {
  const cron = readFileSync(new URL("../api/cron/sync-reviews.ts", import.meta.url), "utf8");
  assert.match(cron, /sendScheduleReminders\(/);
});
