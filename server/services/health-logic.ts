// Saúde da app (folha 11A, aprovada a 23/12/2026): o que conta como problema. Funções puras, testadas em tests/saude-e-bugs.test.ts.
import { createHash } from "node:crypto";
import { INTERRUPTED_MESSAGE } from "../../shared/scheduled-messages.js";
import { CATEGORY_LABEL, type Category } from "./incident-logic.js";
import type { PushLang, PushMessage, DeviceToken } from "./push-logic.js";

const HOUR = 3600_000;
export type RunRow = { createdAt: string | Date; details: any } | null | undefined;
export type RunHealth = { at: string | null; ok: boolean; reason: "ok" | "failed" | "late" | "never"; error: string | null };

/** De noite a de hora a hora não corre: das 22h às 8h são 10 horas, mais o atraso que a Vercel pode ter. */
export const LATE_HOURS = { hourly: 12, nightly: 30 } as const;

export function runHealth(row: RunRow, lateHours: number, now = Date.now()): RunHealth {
  if (!row) return { at: null, ok: false, reason: "never", error: null };
  const at = new Date(row.createdAt).toISOString();
  if (now - Date.parse(at) > lateHours * HOUR) return { at, ok: false, reason: "late", error: null };
  const ok = row.details?.ok === true;
  return { at, ok, reason: ok ? "ok" : "failed", error: ok ? null : String(row.details?.error || "").slice(0, 200) || null };
}
/** Uma passagem começada há menos de 5 minutos pode estar a meio: ainda não se sabe como acaba. */
export const stillRunning = (row: { createdAt: string | Date; details: any }, now = Date.now()) =>
  row.details?.error === INTERRUPTED_MESSAGE && now - new Date(row.createdAt).getTime() < 5 * 60_000;

export type ConnectionRow = { id: number; platform: string; status: string; lastSyncAt: string | Date | null; meta: any; email: string | null };
/** Resultado da última sincronização, como o backoffice o mostra. */
export function lastSyncOf(meta: any): { ok?: boolean; error?: string; imported?: number; partial?: boolean } | null {
  const m = meta || {};
  return m.lastSync ?? (typeof m.ok === "boolean" ? m : null);
}
export const connectionFailing = (c: ConnectionRow) => c.status === "expired" || lastSyncOf(c.meta)?.ok === false;

export type ErrorRow = { source: string; message: string; path: string | null; count: number; last_seen: string | Date };
export type ErrorGroup = { key: string; source: string; message: string; paths: number; path: string | null; count: number; lastSeen: string };
/** O mesmo erro em páginas diferentes conta como um problema só. */
export function groupErrors(rows: ErrorRow[]): ErrorGroup[] {
  const groups = new Map<string, ErrorGroup & { all: Set<string> }>();
  for (const r of rows) {
    const key = createHash("sha256").update(`${r.source}|${r.message}`).digest("hex").slice(0, 16);
    const seen = new Date(r.last_seen).toISOString();
    const g = groups.get(key) ?? { key, source: r.source, message: r.message, paths: 0, path: r.path, count: 0, lastSeen: seen, all: new Set<string>() };
    if (r.path) g.all.add(r.path);
    g.count += Number(r.count) || 0;
    if (seen > g.lastSeen) g.lastSeen = seen;
    groups.set(key, g);
  }
  return [...groups.values()].map(({ all, ...g }) => ({ ...g, paths: all.size })).sort((a, b) => b.lastSeen.localeCompare(a.lastSeen));
}

export type Problem = { key: string; text: Record<PushLang, string> };
type Health = { hourly: RunHealth; nightly: RunHealth; failing: Pick<ConnectionRow, "id" | "platform" | "status">[]; errors: ErrorGroup[] };
const plataforma = (p: string) => p.charAt(0).toUpperCase() + p.slice(1);

export function problemsOf(h: Health): Problem[] {
  const out: Problem[] = [];
  if (!h.hourly.ok) out.push({ key: `hora:${h.hourly.reason}`, text: { pt: "As avaliações não estão a chegar de hora a hora.", en: "Reviews are not arriving every hour.", es: "Las reseñas no están llegando cada hora." } });
  if (!h.nightly.ok) out.push({ key: `noite:${h.nightly.reason}`, text: { pt: "As tarefas da noite falharam.", en: "The nightly tasks failed.", es: "Las tareas de la noche han fallado." } });
  for (const c of h.failing) {
    const p = plataforma(c.platform), fim = c.status === "expired";
    out.push({ key: `ligacao:${c.id}`, text: {
      pt: `Uma ligação de um cliente ao ${p} ${fim ? "expirou" : "está a falhar"}.`,
      en: `A customer's ${p} connection ${fim ? "expired" : "is failing"}.`,
      es: `La conexión de un cliente con ${p} ${fim ? "ha caducado" : "está fallando"}.` } });
  }
  for (const e of h.errors) {
    const onde = e.source === "server" ? { pt: "no servidor", en: "on the server", es: "en el servidor" } : { pt: "no site", en: "on the website", es: "en la web" };
    out.push({ key: `erro:${e.key}`, text: { pt: `Erro técnico novo ${onde.pt}.`, en: `New technical error ${onde.en}.`, es: `Nuevo error técnico ${onde.es}.` } });
  }
  return out;
}

const SEVERITY: Record<string, Record<PushLang, string>> = {
  critical: { pt: "gravidade crítica", en: "critical severity", es: "gravedad crítica" }, high: { pt: "gravidade alta", en: "high severity", es: "gravedad alta" },
  medium: { pt: "gravidade média", en: "medium severity", es: "gravedad media" }, low: { pt: "gravidade baixa", en: "low severity", es: "gravedad baja" },
};
type Notice = { title: Record<PushLang, string>; body: Record<PushLang, string>; data: Record<string, unknown> };

/** Só gravidade e categoria, nunca o texto nem o email de quem reportou: a notificação passa pela Google ou pela Apple e aparece no ecrã bloqueado. */
export function bugNotice(inc: { id: number; severity: string; category: string }): Notice {
  const s = SEVERITY[inc.severity] ?? SEVERITY.medium;
  const c = CATEGORY_LABEL[inc.category as Category] ?? CATEGORY_LABEL.other;
  return {
    title: { pt: `Bug novo · ${s.pt}`, en: `New bug · ${s.en}`, es: `Error nuevo · ${s.es}` },
    body: { pt: `${c}. Toque para ver.`, en: "Tap to see it.", es: "Toque para verlo." },
    data: { screen: "bugs", incidentId: inc.id },
  };
}
export function healthNotice(problems: Problem[]): Notice {
  const n = problems.length, one = (l: PushLang) => problems[0].text[l];
  return n === 1
    ? { title: { pt: "Problema na app", en: "Problem with the app", es: "Problema en la app" }, body: { pt: one("pt"), en: one("en"), es: one("es") }, data: { screen: "saude" } }
    : { title: { pt: `${n} problemas na app`, en: `${n} problems with the app`, es: `${n} problemas en la app` },
        body: { pt: `${one("pt")} Toque para ver todos.`, en: `${one("en")} Tap to see them all.`, es: `${one("es")} Toque para verlos todos.` }, data: { screen: "saude" } };
}
export const noticeMessages = (n: Notice, devices: DeviceToken[]): PushMessage[] =>
  devices.map(({ token, lang }) => ({ to: token, title: n.title[lang], body: n.body[lang], sound: "default", channelId: "administracao", data: n.data }));
