// Plano Agência: mudar a função ou tirar o acesso a uma pessoa da equipa, com a app inteira a correr. Dados inventados.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { arrancarApp } from "./setup/app-inteira.ts";

const DONO = 1, CHEFE = 2, RUI = 3, OUTRA_AGENCIA = 9;
let app: Awaited<ReturnType<typeof arrancarApp>>;
const id = async (pessoa: number) => (await app.sql("SELECT id FROM agency_members WHERE user_id = $1 ORDER BY id LIMIT 1", [pessoa]))[0].id;
const muda = async (quem: number, pessoa: number, body: object) => app.pedir(quem, "PATCH", `/api/agency/members/${await id(pessoa)}`, body);
before(async () => {
  app = await arrancarApp();
  for (const c of [DONO, CHEFE, RUI, OUTRA_AGENCIA]) await app.conta(c, c === DONO || c === OUTRA_AGENCIA ? "agency" : "trial");
  await app.agencia(100, DONO, [CHEFE, RUI]);
  await app.agencia(200, OUTRA_AGENCIA, []);
  await app.sql("UPDATE agency_members SET role = 'admin' WHERE user_id = $1", [CHEFE]);
  await app.sql("INSERT INTO establishments (id, user_id, name) VALUES (10, $1, 'O Lagar')", [DONO]);
});
after(() => app.fechar());

test("a agência cria-se uma só vez, mesmo com dois pedidos ao mesmo tempo (o ecrã fazia dois ao abrir)", async () => {
  await app.conta(8, "agency");
  const abrir = () => app.pedir(8, "GET", "/api/agency/members");
  assert.deepEqual((await Promise.all([abrir(), abrir()])).map((r) => r.status), [200, 200]);
  assert.equal((await app.sql("SELECT id FROM agencies WHERE owner_id = 8")).length, 1);
});

test("a lista traz o nome e o email de cada pessoa, e diz quem se pode editar", async () => {
  const lista = async (quem: number) => (await app.pedir(quem, "GET", "/api/agency/members")).corpo
    .map((m: any) => [m.userId, m.user?.email, m.canEdit]).sort((a: any, b: any) => a[0] - b[0]);
  assert.deepEqual(await lista(DONO), [[DONO, "conta1@exemplo.pt", false], [CHEFE, "conta2@exemplo.pt", true], [RUI, "conta3@exemplo.pt", true]]);
  assert.deepEqual(await lista(CHEFE), [[DONO, "conta1@exemplo.pt", false], [CHEFE, "conta2@exemplo.pt", false], [RUI, "conta3@exemplo.pt", true]], "um administrador não se edita a si próprio");
});

test("suspender tira logo o acesso, mesmo com linhas repetidas de um convite aceite duas vezes, e dá para voltar atrás", async () => {
  await app.sql("INSERT INTO agency_members (agency_id, user_id, role, status) VALUES (100, $1, 'member', 'active')", [RUI]);
  assert.equal((await app.pedir(RUI, "GET", "/api/inbox?establishmentId=10")).status, 200);
  const r = await muda(DONO, RUI, { role: "member", status: "suspended" });
  assert.deepEqual([r.status, r.corpo.status], [200, "suspended"]);
  assert.equal((await app.pedir(RUI, "GET", "/api/inbox?establishmentId=10")).status, 403);
  assert.equal((await muda(DONO, RUI, { status: "active" })).status, 200);
  assert.equal((await app.pedir(RUI, "GET", "/api/inbox?establishmentId=10")).status, 200);
});

test("ninguém mexe no dono nem no próprio acesso; um membro sem administração não muda ninguém", async () => {
  const [dono, proprio, simples] = [await muda(CHEFE, DONO, { status: "suspended" }), await muda(CHEFE, CHEFE, { role: "member" }), await muda(RUI, CHEFE, { status: "suspended" })];
  assert.deepEqual([dono.status, dono.corpo.message], [403, "O acesso do dono da agência não se altera."]);
  assert.deepEqual([proprio.status, proprio.corpo.message], [403, "Não pode alterar o seu próprio acesso."]);
  assert.equal(simples.status, 403);
  assert.equal((await muda(OUTRA_AGENCIA, RUI, { status: "suspended" })).status, 404, "nem de outra agência");
  assert.deepEqual((await app.sql("SELECT DISTINCT user_id, role, status FROM agency_members WHERE agency_id = 100 ORDER BY user_id")),
    [{ user_id: DONO, role: "admin", status: "active" }, { user_id: CHEFE, role: "admin", status: "active" }, { user_id: RUI, role: "member", status: "active" }]);
});

test("a equipa é sempre a da agência por onde se entrou, mesmo que o dono tenha outra gravada na conta", async () => {
  // O dono da 100 ficou ligado à 200 (convite aceite): o administrador da 100 continua a ver e a mexer só na 100.
  await app.sql("UPDATE users SET agency_id = 200 WHERE id = $1", [DONO]);
  await app.sql("INSERT INTO agency_members (agency_id, user_id, role, status) VALUES (200, $1, 'member', 'active')", [DONO]);
  const lista = (await app.pedir(CHEFE, "GET", "/api/agency/members")).corpo;
  assert.deepEqual([...new Set(lista.map((m: any) => m.agencyId))], [100]);
  const [{ id: dela }] = await app.sql("SELECT id FROM agency_members WHERE agency_id = 200 AND user_id = $1", [OUTRA_AGENCIA]);
  assert.equal((await app.pedir(CHEFE, "PATCH", `/api/agency/members/${dela}`, { status: "suspended" })).status, 404);
  assert.equal((await app.pedir(CHEFE, "POST", "/api/agency/invite-member", { email: "nova@exemplo.pt" })).status, 200);
  assert.deepEqual(await app.sql("SELECT agency_id FROM agency_invitations WHERE email = 'nova@exemplo.pt'"), [{ agency_id: 100 }]);
  await app.sql("DELETE FROM agency_invitations"); await app.sql("DELETE FROM agency_members WHERE agency_id = 200 AND user_id = $1", [DONO]);
  assert.deepEqual([...new Set((await app.pedir(DONO, "GET", "/api/agency/members")).corpo.map((m: any) => m.agencyId))], [100], "o dono vê a sua");
  await app.sql("UPDATE users SET agency_id = 100 WHERE id = $1", [DONO]);
});

test("quem tem o plano Agência não entra na equipa de outra: deixava de chegar à sua conta", async () => {
  await app.sql("INSERT INTO agency_invitations (agency_id, email, role, token, invited_by, expires_at) VALUES (200, 'conta1@exemplo.pt', 'member', 'convite-a', $1, now() + interval '1 day'), (100, 'conta7@exemplo.pt', 'member', 'convite-b', $2, now() + interval '1 day')", [OUTRA_AGENCIA, DONO]);
  const recusado = await app.pedir(DONO, "POST", "/api/invitations/convite-a/accept");
  assert.deepEqual([recusado.status, recusado.corpo.message], [409, "Esta conta já gere a sua própria agência. Peça o convite para outro email."]);
  assert.equal((await app.sql("SELECT agency_id FROM users WHERE id = $1", [DONO]))[0].agency_id, 100);
  await app.conta(7, "trial");
  assert.equal((await app.pedir(7, "POST", "/api/invitations/convite-b/accept")).status, 200, "quem não tem agência entra");
  assert.equal((await app.pedir(7, "POST", "/api/invitations/convite-b/accept")).status, 410, "uma só vez");
  // Suspenso, compra o plano Agência para si: voltar a dar-lhe acesso é entrar outra vez, com a mesma regra.
  await muda(DONO, 7, { status: "suspended" });
  await app.sql("UPDATE users SET subscription_plan = 'agency', selected_plan = 'agency' WHERE id = 7");
  assert.equal((await muda(DONO, 7, { status: "active" })).status, 409);
  await app.sql("DELETE FROM agency_members WHERE user_id = 7"); await app.sql("DELETE FROM agency_invitations");
});

test("dois convites ao mesmo tempo para o mesmo email: só fica um", async () => {
  const convidar = () => app.pedir(DONO, "POST", "/api/agency/invite-member", { email: "dupla@exemplo.pt" });
  assert.deepEqual((await Promise.all([convidar(), convidar()])).map((r) => r.status).sort(), [200, 409]);
  await app.sql("DELETE FROM agency_invitations");
});

test("quem ficou com duas agências vê a que tem equipa", async () => {
  await app.conta(11, "agency"); await app.conta(12, "trial");
  await app.sql("INSERT INTO agencies (id, name, owner_id) VALUES (301, 'Vazia', 11), (302, 'Com equipa', 11)");
  await app.sql("INSERT INTO agency_members (agency_id, user_id, role, status) VALUES (301, 11, 'admin', 'active'), (302, 11, 'admin', 'active'), (302, 12, 'member', 'active')");
  const lista = async () => (await app.pedir(11, "GET", "/api/agency/members")).corpo.map((m: any) => m.userId).sort();
  assert.deepEqual(await lista(), [11, 12]);
  await app.sql("UPDATE users SET agency_id = 301 WHERE id = 11");
  assert.deepEqual(await lista(), [11], "a que está na conta manda");
});

test("convidar, aceitar e editar bloqueiam a agência antes de contar as pessoas", () => {
  // Na base de dados de teste as transações já correm uma a uma: sem isto, tirar o bloqueio passava despercebido.
  const codigo = ["routes.ts", "storage.ts"].map((f) => readFileSync(new URL(`../server/${f}`, import.meta.url), "utf8")).join("\n");
  assert.equal(codigo.match(/db\.transaction\(async \(tx\) => \{\s*await (this|storage)\.lockAgencyTeam\(tx, /g)?.length, 3);
  assert.match(codigo, /SELECT 1 FROM agencies WHERE id = \$\{agencyId\} FOR UPDATE/);
});

test("voltar a dar acesso ocupa um lugar: com a equipa cheia, não entra", async () => {
  await muda(DONO, RUI, { status: "suspended" });
  for (const c of [4, 5, 6]) { await app.conta(c, "trial"); await app.sql("INSERT INTO agency_members (agency_id, user_id, role, status) VALUES (100, $1, 'member', 'active')", [c]); }
  const r = await muda(DONO, RUI, { status: "active" });
  assert.equal(r.status, 403);
  assert.match(r.corpo.message, /Limite de 5 utilizadores/);
  assert.equal((await muda(DONO, 4, { status: "active", role: "admin" })).status, 200, "quem já lá está não conta duas vezes");
  // Um lugar livre e dois pedidos ao mesmo tempo: só entra um.
  await muda(DONO, 5, { status: "suspended" });
  const dois = await Promise.all([muda(DONO, RUI, { status: "active" }), muda(DONO, 5, { status: "active" })]);
  assert.deepEqual(dois.map((x) => x.status).sort(), [200, 403]);
});
