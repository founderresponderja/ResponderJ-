// RJ-5.5: membros da equipa de uma agência.
import { test } from "node:test";
import assert from "node:assert/strict";
import { memberBlockedReason, memberKeepsOwnIdentity, canManageTeam, refuseMember, rulePath } from "../server/middleware/member-rules.ts";

test("membros não fazem pagamentos", () => {
  assert.ok(memberBlockedReason("POST", "/api/billing/create-checkout-session"));
  assert.ok(memberBlockedReason("POST", "/api/billing/cancel"));
  assert.ok(memberBlockedReason("GET", "/api/billing/portal"));
});

test("membros trabalham nas reviews, respostas e clientes", () => {
  for (const [m, p] of [
    ["GET", "/api/inbox"], ["POST", "/api/generate-response"], ["POST", "/api/responses/12/accept"],
    ["GET", "/api/agency/clients"], ["GET", "/api/billing/me"], ["GET", "/api/billing/plans"],
  ]) assert.equal(memberBlockedReason(m, p), null, `${m} ${p}`);
});

test("backoffice e convites correm sempre como o próprio membro", () => {
  assert.ok(memberKeepsOwnIdentity("/api/backoffice/me"));
  assert.ok(memberKeepsOwnIdentity("/api/invitations/abc/accept"));
  assert.ok(memberKeepsOwnIdentity("/api/consents/accept"));
  assert.ok(!memberKeepsOwnIdentity("/api/inbox"));
});

test("gestão da equipa: dono ou administrador da equipa", () => {
  assert.ok(canManageTeam({ isOwner: true }));
  assert.ok(canManageTeam({ isOwner: false, memberRole: "admin" }));
  assert.ok(!canManageTeam({ isOwner: false, memberRole: "member" }));
  assert.ok(!canManageTeam({ isOwner: false, memberRole: null }));
});

test("as regras comparam só o caminho, em minúsculas", () => {
  assert.equal(rulePath("/api/Account/Export?format=html"), "/api/account/export");
  assert.equal(rulePath("https://www.responderja.pt/api/account/export"), "/api/account/export");
  assert.equal(rulePath("/api\\account\\export#x"), "/api/account/export");
  assert.ok(memberKeepsOwnIdentity("/api/Account/export"));
  assert.ok(memberBlockedReason("POST", "/api/Billing/portal"));
  const res: any = { status(c: number) { this.codigo = c; return this; }, json(b: unknown) { this.corpo = b; } };
  let seguiu = 0;
  refuseMember({ member: { id: 2 } }, res, () => seguiu++);
  refuseMember({}, res, () => seguiu++);
  assert.deepEqual([res.codigo, seguiu], [403, 1]);
});
