// Plano Agência: mudar a função ou tirar o acesso a uma pessoa da equipa, com a app inteira a correr. Dados inventados.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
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

test("voltar a dar acesso ocupa um lugar: com a equipa cheia, não entra", async () => {
  await muda(DONO, RUI, { status: "suspended" });
  for (const c of [4, 5, 6]) { await app.conta(c, "trial"); await app.sql("INSERT INTO agency_members (agency_id, user_id, role, status) VALUES (100, $1, 'member', 'active')", [c]); }
  const r = await muda(DONO, RUI, { status: "active" });
  assert.equal(r.status, 403);
  assert.match(r.corpo.message, /Limite de 5 utilizadores/);
  assert.equal((await muda(DONO, 4, { status: "active", role: "admin" })).status, 200, "quem já lá está não conta duas vezes");
});
