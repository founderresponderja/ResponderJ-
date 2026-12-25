// Reclamações e imagens dos reportes cifradas na base de dados (23/12/2026). Antes, uma cópia da base de dados
// bastava para ler o nome, a morada e a queixa de cada consumidor.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { eq } from "drizzle-orm";
import { getTableConfig } from "drizzle-orm/pg-core";
import { pg, criarTabela } from "./setup/base-em-memoria.ts";

process.env.ENCRYPTION_KEY = "chave-so-para-testes";
const { SEALED_PREFIX, seal, unseal } = await import("../shared/encrypted-text.ts");
const { complaints, incidentAttachments, incidentEvents, incidents, users } = await import("../shared/schema.ts");
const { SEALED_COLUMNS, sealOldData } = await import("../server/services/seal-old-data.ts");
const { db } = await import("./setup/fakes/db.ts");

const DADOS = {
  fromEmail: "livro@exemplo.pt", subject: "Reclamação de Ana Inventada", body: "Fui mal atendida. Ação, ñ, 😀",
  responseText: "Pedimos desculpa.", consumerName: "Ana Inventada", consumerEmail: "ana@exemplo.pt",
  consumerAddress: "Rua Inventada, 1", replyTo: "ana@exemplo.pt",
};
const longe = () => ({ deadline: Date.now() + 60_000 });

before(async () => { for (const t of [complaints, incidents, incidentAttachments, incidentEvents, users]) await criarTabela(t); });
after(() => pg.close());

test("na base de dados não se lê nada; pela app lê-se tudo, sozinho ou numa lista", async () => {
  const [gravada] = await db.insert(complaints).values({ id: 1, establishmentId: 1, userId: 1, source: "livro_reclamacoes", reference: "ROR1", ...DADOS } as any).returning();
  assert.equal(gravada.body, DADOS.body);
  const { rows: [crua] } = await pg.query<any>("SELECT * FROM complaints WHERE id = 1");
  const tudo = JSON.stringify(crua);
  for (const valor of Object.values(DADOS)) assert.ok(!tudo.includes(valor), `«${valor}» está em claro`);
  assert.equal(crua.reference, "ROR1", "o número fica em claro: é por ele que se detetam repetidas");
  const [lida] = await db.select().from(complaints).where(eq(complaints.id, 1));
  for (const [campo, valor] of Object.entries(DADOS)) assert.equal((lida as any)[campo], valor);
  await db.update(complaints).set({ responseText: null, consumerName: "Rui Inventado" }).where(eq(complaints.id, 1));
  const [depois] = await db.select().from(complaints).where(eq(complaints.id, 1));
  assert.deepEqual([depois.responseText, depois.consumerName, depois.body], [null, "Rui Inventado", DADOS.body]);
});

test("a imagem de um reporte volta igual, byte a byte", async () => {
  const imagem = Buffer.from(Array.from({ length: 5000 }, (_, i) => i % 256)).toString("base64");
  await db.insert(incidentAttachments).values({ id: 1, incidentId: 1, contentType: "image/png", sizeBytes: 5000, dataBase64: imagem } as any);
  const { rows: [crua] } = await pg.query<any>("SELECT data_base64 FROM incident_attachments WHERE id = 1");
  assert.ok(crua.data_base64.startsWith(SEALED_PREFIX));
  const [lida] = await db.select().from(incidentAttachments);
  assert.equal(lida.dataBase64, imagem);
});

test("reportes: o texto fica cifrado e a Sofia da administração continua a lê-lo", async () => {
  const venceu = new Date(Date.now() - 1000);
  await db.insert(users).values({ id: 7, email: "op@exemplo.pt" } as any);
  await db.insert(incidents).values([
    { id: 1, reporterEmail: "rita@exemplo.pt", subject: "Botão partido", description: "O João Inventado não consegue entrar", aiSummary: "Entrada falha", aiReason: "Bloqueia",
      category: "other", severity: "high", status: "open", slaBusinessDays: 1, dueAt: venceu, assignedTo: 7 },
    { id: 2, reporterEmail: "rita@exemplo.pt", description: "Já tratado", category: "other", severity: "low", status: "resolved", slaBusinessDays: 1, dueAt: venceu },
  ] as any);
  const { rows } = await pg.query<any>("SELECT * FROM incidents WHERE id = 1");
  assert.doesNotMatch(JSON.stringify(rows), /Botão|Inventado|Entrada falha|Bloqueia/);
  const { runReadTool } = await import("../server/sofia/tools.ts");
  const runTool = (nome: string, args: any) => runReadTool({ user: { id: 7, role: "super_admin" }, audience: "super_admin" } as any, nome, args);
  const lista = await runTool("list_incidents", { filter: "overdue", severity: "high" });
  assert.equal(lista.incidents.length, 1);
  assert.deepEqual([lista.incidents[0].summary, lista.incidents[0].aiReason, lista.incidents[0].assignedTo, lista.incidents[0].overdue], ["Entrada falha", "Bloqueia", "op@exemplo.pt", true]);
  assert.deepEqual((await runTool("list_incidents", { filter: "all" })).incidents.map((i: any) => i.id), [1, 2], "os resolvidos no fim");
  const { incident } = await runTool("get_incident", { incident_id: 1 });
  assert.deepEqual([incident.subject, incident.description, incident.attachments, incident.assigned_email], ["Botão partido", "O João Inventado não consegue entrar", 1, "op@exemplo.pt"]);
});

test("o que já lá estava em claro continua a ler-se e passa a cifrado, sem se perder nada", async () => {
  await pg.query("INSERT INTO complaints (id, establishment_id, user_id, source, body, consumer_name, subject) VALUES (2, 1, 1, 'portal_queixa', $1, 'Eva Inventada', '')", [DADOS.body]);
  await pg.query("INSERT INTO incident_attachments (id, incident_id, content_type, size_bytes, data_base64) VALUES (2, 1, 'image/png', 3, 'QUJD')");
  const antiga = async () => (await db.select().from(complaints).where(eq(complaints.id, 2)))[0];
  assert.equal((await antiga()).body, DADOS.body);
  assert.deepEqual(await sealOldData({ deadline: Date.now() - 1 }), { sealed: 0, pending: 4, failed: [] }, "sem tempo, não começa e diz quantos faltam");
  assert.deepEqual(await sealOldData(longe()), { sealed: 4, pending: 0, failed: [] });
  const { rows: [crua] } = await pg.query<any>("SELECT body, consumer_name, subject, from_email FROM complaints WHERE id = 2");
  assert.ok([crua.body, crua.consumer_name, crua.subject].every((v) => v.startsWith(SEALED_PREFIX)));
  assert.equal(crua.from_email, null);
  assert.deepEqual([(await antiga()).body, (await antiga()).consumerName, (await antiga()).subject], [DADOS.body, "Eva Inventada", ""]);
  assert.equal((await db.select().from(incidentAttachments).where(eq(incidentAttachments.id, 2)))[0].dataBase64, "QUJD");
  assert.deepEqual(await sealOldData(longe()), { sealed: 0, pending: 0, failed: [] }, "à segunda não há nada a fazer");
});

test("se uma coluna falhar: as outras seguem, a administração fica a saber e o texto não vai para os registos", async () => {
  await pg.exec(`CREATE TABLE app_errors (fingerprint text UNIQUE, source text, kind text, message text, path text, sample jsonb, last_user_id int, count int DEFAULT 1, last_seen timestamptz, resolved_at timestamptz);
    CREATE FUNCTION falha() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'falha de teste'; END $$ LANGUAGE plpgsql;
    INSERT INTO complaints (id, establishment_id, user_id, source, consumer_email) VALUES (3, 1, 1, 'livro_reclamacoes', 'zita@exemplo.pt');
    INSERT INTO incident_attachments (id, incident_id, content_type, size_bytes, data_base64) VALUES (3, 1, 'image/png', 3, 'REVG');
    CREATE TRIGGER t BEFORE UPDATE ON complaints FOR EACH ROW EXECUTE FUNCTION falha();`);
  const resultado = await sealOldData(longe());
  assert.deepEqual(resultado, { sealed: 1, pending: 0, failed: ["complaints.consumer_email"] });
  const { rows } = await pg.query<any>("SELECT * FROM app_errors");
  assert.equal(rows.length, 1);
  assert.match(rows[0].message, /complaints\.consumer_email: falha de teste/);
  assert.doesNotMatch(JSON.stringify([rows, resultado]), /zita/);
  await pg.exec("DROP TRIGGER t ON complaints");
  assert.equal((await sealOldData(longe())).sealed, 1);
});

test("chave errada, valor mexido ou trocado de coluna: erro, nunca um texto vazio", () => {
  const valor = seal("segredo", "complaints.body");
  assert.notEqual(valor, seal("segredo", "complaints.body"), "dois textos iguais não ficam iguais");
  assert.throws(() => unseal(valor, "complaints.subject"), /complaints\.subject/);
  const bytes = Buffer.from(valor.slice(SEALED_PREFIX.length), "base64"); bytes[bytes.length - 1] ^= 1;
  assert.throws(() => unseal(SEALED_PREFIX + bytes.toString("base64"), "complaints.body"));
  assert.throws(() => unseal(SEALED_PREFIX + "AAAA", "complaints.body"));
  process.env.ENCRYPTION_KEY = "outra";
  try { assert.throws(() => unseal(valor, "complaints.body")); } finally { process.env.ENCRYPTION_KEY = "chave-so-para-testes"; }
  assert.equal(unseal(valor, "complaints.body"), "segredo");
});

test("em produção sem chave não se grava nada", () => {
  const { ENCRYPTION_KEY, NODE_ENV } = process.env;
  try { delete process.env.ENCRYPTION_KEY; process.env.NODE_ENV = "production"; assert.throws(() => seal("x", "a.b"), /ENCRYPTION_KEY em falta/); }
  finally { process.env.ENCRYPTION_KEY = ENCRYPTION_KEY; if (NODE_ENV === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = NODE_ENV; }
});

test("200 reclamações abrem depressa", () => {
  const texto = "x".repeat(20_000), valores = Array.from({ length: 200 }, () => seal(texto, "complaints.body"));
  const t = Date.now(); for (const v of valores) unseal(v, "complaints.body");
  assert.ok(Date.now() - t < 2000, "a chave só se calcula uma vez");
});

test("a conversão cobre todas as colunas cifradas do schema e nenhum SQL à mão lê essas colunas", () => {
  for (const { table, columns } of SEALED_COLUMNS) {
    const c = getTableConfig(table);
    const cifradas = c.columns.filter((x) => x.columnType === "PgCustomColumn");
    assert.deepEqual(cifradas.map((x) => x.name).sort(), [...columns].sort());
    for (const x of cifradas) assert.throws(() => x.mapFromDriverValue(SEALED_PREFIX + "AAAA"), new RegExp(`${c.name}\\.${x.name}`), "o id é tabela.coluna");
  }
  const ficheiros = (pasta: string): string[] => readdirSync(pasta).flatMap((f) => statSync(`${pasta}/${f}`).isDirectory() ? ficheiros(`${pasta}/${f}`) : [`${pasta}/${f}`]);
  for (const f of [...ficheiros("server"), ...ficheiros("api")].filter((x) => x.endsWith(".ts") && !x.endsWith("seal-old-data.ts"))) {
    const codigo = readFileSync(f, "utf8");
    assert.doesNotMatch(codigo, /data_base64|(FROM|JOIN|UPDATE|INTO)\s+(complaints\b|\$\{(complaints|incidentAttachments)\})/, f);
    assert.doesNotMatch(codigo, /(eq|ne|like|ilike|inArray|asc|desc)\((complaints\.(fromEmail|subject|body|responseText|consumer\w+|replyTo)|incidentAttachments\.dataBase64)\b/, f);
    assert.doesNotMatch(codigo, /\bi\.(subject|description|ai_summary|ai_reason)\b|(eq|ne|like|ilike|inArray|asc|desc)\(incidents\.(subject|description|aiSummary|aiReason)\b/, f);
    assert.doesNotMatch(codigo, /\$\{(complaints\.(fromEmail|subject|body|responseText|consumer\w+|replyTo)|incidentAttachments\.dataBase64)\}/, f);
  }
  // O navegador e a app nunca importam o schema nem a cifra.
  for (const f of [...ficheiros("components"), ...ficheiros("mobile/src")].filter((x) => /\.tsx?$/.test(x))) assert.doesNotMatch(readFileSync(f, "utf8"), /shared\/(schema|encrypted-text)/, f);
});
