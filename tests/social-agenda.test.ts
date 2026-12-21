// Calendário do Social (maqueta aprovada a 21/12/2026): agendar publicações e lembrete na manhã do dia.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  SCHEDULE_LIMITS, lisbonDay, lisbonTime, monthGrid, monthRange, ownImageUrl, reminderContent, reminderDue, validateSchedule,
} from "../shared/social-schedule.ts";
import { MESSAGES } from "../server/i18n/messages.ts";

const now = new Date("2026-12-21T10:00:00Z");

test("valida o agendamento", () => {
  const ok = validateSchedule({ platform: "instagram", text: "  Menu de Ano Novo  ", scheduledFor: "2027-01-02T12:00:00Z" }, now);
  assert.ok("value" in ok);
  if ("value" in ok) { assert.equal(ok.value.text, "Menu de Ano Novo"); assert.equal(ok.value.imageUrl, null); assert.equal(ok.value.establishmentId, null); }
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

test("só guarda imagens da própria biblioteca", () => {
  assert.equal(ownImageUrl("/api/social/images/12"), "/api/social/images/12");
  assert.equal(ownImageUrl("https://exemplo.pt/x.png"), null);
  assert.equal(ownImageUrl("/api/social/images/12?x=1"), null);
  assert.equal(ownImageUrl("blob:http://localhost/abc"), null);
  assert.equal(ownImageUrl(undefined), null);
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
