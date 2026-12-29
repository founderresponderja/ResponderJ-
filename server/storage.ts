import { PLACEHOLDER_BUSINESS_NAME } from "../shared/business-name.js";
import { PLANS } from "../shared/plans.js";
import { canAccept, managesOwnAgency, seatsTaken } from "./services/agency-invite-logic.js";

import { users, leads, automationRules, responses, establishments, creditTransactions, agencyMembers, agencies, agencyInvitations, InsertUser, User, InsertLead, Lead, AutomationRule, InsertResponse, Response, InsertEstablishment, Establishment, InsertCreditTransaction, CreditTransaction, oauthStates, OAuthState, InsertOAuthState } from "../shared/schema.js";

// Um só tipo de resultado (o projeto compila sem strictNullChecks, onde uniões discriminadas não estreitam).
export interface AcceptChargeResult {
  ok: boolean;
  response?: Response;
  creditsRemaining?: number;
  reason?: "not_acceptable" | "insufficient_credits";
}
import { db } from "./db.js";
import { eq, or, and, desc, sql, gte, lt, isNull, ne } from "drizzle-orm";

/** A base de dados, ou uma transação aberta nela. */
type Reader = Pick<typeof db, "select">;

export class DatabaseStorage {
  // Users
  async getUser(id: string | number): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, Number(id)));
    return user;
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.email, email));
    return user;
  }

  async getUserByClerkId(clerkUserId: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.clerkUserId, clerkUserId));
    return user;
  }

  async setUserClerkId(userId: number, clerkUserId: string): Promise<User> {
    const [user] = await db.update(users)
      .set({ clerkUserId, updatedAt: new Date() })
      .where(eq(users.id, userId))
      .returning();
    return user;
  }

  // Returns the user's first establishment, creating one when none exists, so that
  // platform connections and reviews always have an establishment to belong to (RJ-1.1).
  async ensureEstablishmentForUser(userId: number): Promise<Establishment> {
    const existing = await this.getBusinessProfile(userId);
    if (existing) return existing;
    const user = await this.getUser(userId);
    const [created] = await db.insert(establishments).values({
      userId,
      name: user?.companyName?.trim() || PLACEHOLDER_BUSINESS_NAME,
      brandTone: "profissional",
    }).returning();
    return created;
  }

  async getUserById(id: string | number): Promise<User | undefined> {
    return this.getUser(id);
  }

  async getUserByStripeCustomerId(customerId: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.stripeCustomerId, customerId));
    return user;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db.insert(users).values(insertUser).returning();
    return user;
  }

  async updateUser(id: string | number, updateUser: Partial<User>): Promise<User> {
    const [user] = await db.update(users).set(updateUser).where(eq(users.id, Number(id))).returning();
    return user;
  }

  async deleteUser(id: string | number): Promise<void> {
    await db.delete(users).where(eq(users.id, Number(id)));
  }

  async createLead(lead: InsertLead): Promise<Lead> {
    const [newLead] = await db.insert(leads).values(lead).returning();
    return newLead;
  }

  async checkLeadExists(email: string): Promise<boolean> {
    // Optimized check using simple select 1
    const [lead] = await db.select({ id: leads.id }).from(leads).where(eq(leads.email, email)).limit(1);
    return !!lead;
  }

  // Automation Rules
  async getAutomationRules(userId: number | string): Promise<AutomationRule[]> {
    return await db.select().from(automationRules).where(eq(automationRules.userId, Number(userId)));
  }

  async updateAutomationRule(id: number | string, rule: Partial<AutomationRule>): Promise<AutomationRule> {
    const [updatedRule] = await db.update(automationRules).set(rule).where(eq(automationRules.id, Number(id))).returning();
    return updatedRule;
  }

  async getAiResponse(id: number | string): Promise<Response | undefined> {
    const [response] = await db.select().from(responses).where(eq(responses.id, Number(id))).limit(1);
    return response;
  }

  async createAiResponse(response: InsertResponse): Promise<Response> {
    const [newResponse] = await db.insert(responses).values(response).returning();
    return newResponse;
  }

  async updateAiResponse(id: number | string, response: Partial<Response>): Promise<Response> {
    const [updatedResponse] = await db.update(responses).set(response).where(eq(responses.id, Number(id))).returning();
    return updatedResponse;
  }

  async createCreditTransaction(transaction: InsertCreditTransaction): Promise<CreditTransaction> {
    const [newTransaction] = await db.insert(creditTransactions).values(transaction).returning();
    return newTransaction;
  }

  /** Respostas dadas ou tiradas à parte do plano (bónus, acertos), sem contar as gastas. */
  async getCreditsGivenSince(userId: number | string, since: Date): Promise<number> {
    const [row] = await db.select({ total: sql<number>`COALESCE(SUM(${creditTransactions.amount}), 0)::int` }).from(creditTransactions)
      .where(and(eq(creditTransactions.userId, Number(userId)), ne(creditTransactions.type, "usage"), gte(creditTransactions.createdAt, since)));
    return Number(row?.total || 0);
  }

  /**
   * RJ-6.3: aceitar uma resposta e cobrar o crédito numa só transação.
   * 1) muda o estado só se a resposta ainda estiver pendente/editada (trava duplo clique e
   *    pedidos em paralelo: antes os dois passavam a verificação e cobravam 2 créditos);
   * 2) desconta o crédito só se houver saldo;
   * 3) regista o movimento.
   * Se algum passo falhar, nada fica gravado.
   */
  async acceptResponseAndCharge(input: {
    responseId: number; userId: number; cost: number; update: Record<string, any>; description: string;
  }): Promise<AcceptChargeResult> {
    class Abort extends Error { constructor(public reason: "not_acceptable" | "insufficient_credits") { super(reason); } }
    try {
      return await db.transaction(async (tx) => {
        const [claimed] = await tx.update(responses)
          .set(input.update)
          .where(and(
            eq(responses.id, input.responseId),
            eq(responses.userId, input.userId),
            or(eq(responses.approvalStatus, "pending"), eq(responses.approvalStatus, "edited")),
            // approvedAt só é preenchido aqui: marca que a resposta já foi cobrada. "edited" também
            // quer dizer "texto editado antes de aceitar", por isso o estado sozinho não chega.
            isNull(responses.approvedAt),
          ))
          .returning();
        if (!claimed) throw new Abort("not_acceptable");

        const [charged] = await tx.update(users)
          .set({
            credits: sql`${users.credits} - ${input.cost}`,
            creditsUsedThisPeriod: sql`COALESCE(${users.creditsUsedThisPeriod}, 0) + ${input.cost}`,
            updatedAt: new Date(),
          })
          .where(and(eq(users.id, input.userId), gte(users.credits, input.cost)))
          .returning({ creditsRemaining: users.credits });
        if (!charged) throw new Abort("insufficient_credits");

        await tx.insert(creditTransactions).values({
          userId: input.userId,
          amount: -input.cost,
          type: "usage",
          description: input.description,
          relatedResponseId: input.responseId,
        } as any);

        return { ok: true, response: claimed, creditsRemaining: Number(charged.creditsRemaining) } as AcceptChargeResult;
      });
    } catch (error) {
      if (error instanceof Abort) {
        const creditsRemaining = error.reason === "insufficient_credits"
          ? await this.getUserCreditBalance(input.userId).catch(() => undefined)
          : undefined;
        return { ok: false, reason: error.reason, creditsRemaining } as AcceptChargeResult;
      }
      throw error;
    }
  }

  async deductUserCreditsAtomic(
    userId: number | string,
    amount: number
  ): Promise<{ ok: boolean; creditsRemaining: number }> {
    try {
      const result = await db
        .update(users)
        .set({
          credits: sql`${users.credits} - ${amount}`,
          creditsUsedThisPeriod: sql`COALESCE(${users.creditsUsedThisPeriod}, 0) + ${amount}`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(users.id, Number(userId)),
            gte(users.credits, amount)
          )
        )
        .returning({ creditsRemaining: users.credits });

      if (result.length === 0) {
        const current = await this.getUserCreditBalance(userId);
        return { ok: false, creditsRemaining: current };
      }

      return {
        ok: true,
        creditsRemaining: result[0].creditsRemaining,
      };
    } catch (error) {
      console.error("[storage.deductUserCreditsAtomic] error:", error);
      return { ok: false, creditsRemaining: 0 };
    }
  }

  async getUserCreditBalance(userId: number | string): Promise<number> {
    const user = await this.getUser(userId);
    return user?.credits || 0;
  }

  async updateUserStripeInfo(userId: number | string, info: { customerId?: string, subscriptionId?: string }): Promise<void> {
    const updateData: any = {};
    if (info.customerId) updateData.stripeCustomerId = info.customerId;
    if (info.subscriptionId) updateData.stripeSubscriptionId = info.subscriptionId;
    
    await db.update(users).set(updateData).where(eq(users.id, Number(userId)));
  }

  async updateUserStripeCustomerId(userId: number | string, customerId: string): Promise<void> {
    await this.updateUserStripeInfo(userId, { customerId });
  }

  // Business Profile
  async getBusinessProfile(userId: number | string): Promise<Establishment | undefined> {
    const [profile] = await db.select().from(establishments).where(eq(establishments.userId, Number(userId)));
    return profile;
  }

  async createBusinessProfile(profile: InsertEstablishment): Promise<Establishment> {
    const existing = await this.getBusinessProfile(profile.userId);
    if (existing) {
      const [updated] = await db.update(establishments).set(profile).where(eq(establishments.id, existing.id)).returning();
      return updated;
    }
    const [newProfile] = await db.insert(establishments).values(profile).returning();
    return newProfile;
  }

  // Agency
  async getAgencyInvitationByToken(token: string): Promise<any> {
    const [invite] = await db.select().from(agencyInvitations).where(eq(agencyInvitations.token, token));
    return invite;
  }

  async getAgencyInvitations(agencyId: number | string, on: Reader = db): Promise<any[]> {
    return await on.select().from(agencyInvitations).where(eq(agencyInvitations.agencyId, Number(agencyId)));
  }

  /** Emails das pessoas que já estão na equipa (o dono incluído). */
  async getAgencyMemberEmails(agencyId: number | string, on: Reader = db): Promise<string[]> {
    const rows = await on.select({ email: users.email }).from(agencyMembers)
      .innerJoin(users, eq(users.id, agencyMembers.userId))
      .where(eq(agencyMembers.agencyId, Number(agencyId)));
    return rows.map((r: any) => String(r.email || "")).filter(Boolean);
  }

  async acceptAgencyInvitation(token: string, userId: number | string): Promise<void> {
    const invite = await this.getAgencyInvitationByToken(token);
    if (!invite) throw new Error("Convite inválido ou expirado");

    if (managesOwnAgency(await this.getUser(Number(userId)))) {
      throw Object.assign(new Error("Esta conta já gere a sua própria agência. Peça o convite para outro email."), { status: 409 });
    }

    // RJ-2.4: só convites pendentes e dentro do prazo; sem linhas repetidas; limite da equipa.
    await db.transaction(async (tx) => {
      await this.lockAgencyTeam(tx, invite.agencyId);
      const [current] = await tx.select().from(agencyInvitations).where(eq(agencyInvitations.token, token));
      if (!current) throw new Error("Convite inválido ou expirado");
      const check = canAccept(current);
      if (!check.ok) throw Object.assign(new Error(check.message), { status: check.status });

      const members = await this.getAgencyMembers(invite.agencyId, tx);
      const alreadyMember = members.some((m: any) => Number(m.userId) === Number(userId));
      const limit = PLANS.agency.users;
      if (!alreadyMember && limit !== -1 && seatsTaken(members, []) >= limit) {
        throw Object.assign(new Error(`A equipa já tem ${limit} utilizadores.`), { status: 403 });
      }

      await tx.update(agencyInvitations).set({ status: 'accepted', acceptedAt: new Date(), acceptedBy: Number(userId) })
        .where(eq(agencyInvitations.token, token));
      if (!alreadyMember) await tx.insert(agencyMembers).values({
        agencyId: invite.agencyId,
        userId: Number(userId),
        role: invite.role,
        status: 'active',
        invitedBy: invite.invitedBy,
        joinedAt: new Date()
      });
      // O membro fica ligado à agência (antes não ficava, e não via nada da equipa).
      await tx.update(users).set({ agencyId: invite.agencyId, updatedAt: new Date() }).where(eq(users.id, Number(userId)));
    });
  }

  /** A agência de que esta pessoa é dona. Na primeira vez cria-a, com a conta bloqueada: dois pedidos ao mesmo tempo não criam duas. */
  async getOrCreateOwnAgency(user: User): Promise<number> {
    const userId = Number(user.id);
    // Com duas (houve quem as criasse sem querer), vale a que está na conta; senão, a que tem mais gente.
    const people = sql<number>`count(${agencyMembers.id})`;
    const own = async (on: Reader) => {
      const rows = await on.select({ id: agencies.id }).from(agencies)
        .leftJoin(agencyMembers, and(eq(agencyMembers.agencyId, agencies.id), eq(agencyMembers.status, "active")))
        .where(eq(agencies.ownerId, userId)).groupBy(agencies.id).orderBy(desc(people), agencies.id);
      return (rows.find((a) => a.id === Number(user.agencyId)) ?? rows[0])?.id;
    };
    const existing = await own(db);
    if (existing) return existing;
    return db.transaction(async (tx) => {
      await tx.execute(sql`SELECT 1 FROM users WHERE id = ${userId} FOR UPDATE`);
      const created = await own(tx);
      if (created) return created;
      const [agency] = await tx.insert(agencies)
        .values({ name: user.companyName || `Agência de ${user.firstName || user.email}`, ownerId: userId }).returning();
      await tx.insert(agencyMembers).values({ agencyId: agency.id, userId, role: "admin", status: "active", joinedAt: new Date() });
      await tx.update(users).set({ agencyId: agency.id, isAgencyOwner: true, updatedAt: new Date() }).where(eq(users.id, userId));
      return agency.id;
    });
  }

  /** Uma mudança de equipa de cada vez por agência, dentro de uma transação: dois pedidos ao mesmo tempo não passam do limite de pessoas. */
  async lockAgencyTeam(tx: { execute: (query: any) => Promise<any> }, agencyId: number): Promise<void> {
    await tx.execute(sql`SELECT 1 FROM agencies WHERE id = ${agencyId} FOR UPDATE`);
  }

  async getAgencyMembers(agencyId: number | string, on: Reader = db): Promise<any[]> {
    return await on.select().from(agencyMembers).where(eq(agencyMembers.agencyId, Number(agencyId)));
  }

  async inviteAgencyMember(agencyId: number | string, email: string, role: string, invitedBy: number | string, on: Pick<typeof db, "insert"> = db): Promise<any> {
    // Token imprevisível (antes Math.random, que não serve para segredos).
    const token = (await import("node:crypto")).randomBytes(24).toString("base64url");
    const [invite] = await on.insert(agencyInvitations).values({
      agencyId: Number(agencyId),
      email,
      role,
      token,
      invitedBy: Number(invitedBy),
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
    }).returning();
    return invite;
  }

  // OAuth State methods
  async createOAuthState(state: InsertOAuthState): Promise<OAuthState> {
    const [row] = await db.insert(oauthStates).values(state).returning();
    return row;
  }

  async getOAuthState(stateValue: string): Promise<OAuthState | undefined> {
    const [row] = await db
      .select()
      .from(oauthStates)
      .where(eq(oauthStates.state, stateValue))
      .limit(1);
    return row;
  }

  async deleteOAuthState(stateValue: string): Promise<void> {
    await db.delete(oauthStates).where(eq(oauthStates.state, stateValue));
  }

  async cleanupExpiredOAuthStates(): Promise<number> {
    const result = await db
      .delete(oauthStates)
      .where(lt(oauthStates.expiresAt, new Date()))
      .returning({ id: oauthStates.id });
    return result.length;
  }
}

export const storage = new DatabaseStorage();
