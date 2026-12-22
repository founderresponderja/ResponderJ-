import { PLACEHOLDER_BUSINESS_NAME } from "../shared/business-name.js";
import { PLANS } from "../shared/plans.js";
import { canAccept, managesOwnAgency, seatsTaken } from "./services/agency-invite-logic.js";

import { 
  users, leads, automationRules, responses, establishments, creditTransactions, 
  subscriptions, corporateSocialAccounts, corporatePosts, agencyMembers, 
  agencies, agencyInvitations, referrals, referralRewards, pageContents, 
  InsertUser, User, InsertLead, Lead, InsertAutomationRule, AutomationRule,
  InsertResponse, Response, InsertEstablishment, Establishment, 
  InsertCreditTransaction, CreditTransaction, InsertSubscription, Subscription,
  InsertEmailSequence, EmailSequence,
  InsertReferral, Referral, InsertReferralReward, ReferralReward,
  creditPackages, InsertCreditPackage, CreditPackage,
  qualityFeedback, InsertQualityFeedback, QualityFeedback,
  oauthStates, OAuthState, InsertOAuthState
} from "../shared/schema.js";

// Um só tipo de resultado (o projeto compila sem strictNullChecks, onde uniões discriminadas não estreitam).
export interface AcceptChargeResult {
  ok: boolean;
  response?: Response;
  creditsRemaining?: number;
  reason?: "not_acceptable" | "insufficient_credits";
}
import { db } from "./db.js";
import { eq, ilike, or, and, desc, sql, gte, lt, isNull, ne } from "drizzle-orm";

/** A base de dados, ou uma transação aberta nela. */
type Reader = Pick<typeof db, "select">;

export interface IStorage {
  
  // User methods
  getUser(id: string | number): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  getUserByClerkId(clerkUserId: string): Promise<User | undefined>;
  setUserClerkId(userId: number, clerkUserId: string): Promise<User>;
  ensureEstablishmentForUser(userId: number): Promise<Establishment>;
  getUserById(id: string | number): Promise<User | undefined>;
  getUserByStripeCustomerId(customerId: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  updateUser(id: string | number, user: Partial<User>): Promise<User>;
  deleteUser(id: string | number): Promise<void>;
  getAllUsersForAdmin(): Promise<User[]>;
  getAdminUsers(): Promise<User[]>;
  
  // Auth methods
  setPasswordResetToken(userId: number, token: string | null, expires: Date | null): Promise<void>;
  getUserByPasswordResetToken(token: string): Promise<User | undefined>;
  resetUserPassword(userId: number, password: string): Promise<void>;
  getUserByEmailVerificationToken(token: string): Promise<User | undefined>;
  
  // Lead methods
  getLeads(offset: number, limit: number): Promise<Lead[]>;
  getLeadsCount(): Promise<number>;
  createLead(lead: InsertLead): Promise<Lead>;
  updateLead(id: number | string, lead: Partial<Lead>): Promise<Lead>;
  deleteLead(id: number | string): Promise<void>;
  checkLeadExists(email: string): Promise<boolean>;
  searchLeads(query: string): Promise<Lead[]>;
  getLeadsByStatus(status: string): Promise<Lead[]>;
  importLeadsFromCSV(csvData: any[]): Promise<{ imported: number; skipped: number; errors: string[] }>;
  exportLeadsToCSV(): Promise<string>;
  getLeadsForEmailSequence(): Promise<Lead[]>;
  updateLeadEmailStatus(id: number | string, status: string, date?: Date): Promise<void>;
  getLeadsByEmailStatus(status: string): Promise<Lead[]>;
  
  // Automation Rules
  getAutomationRules(userId: number | string): Promise<AutomationRule[]>;
  createAutomationRule(rule: InsertAutomationRule): Promise<AutomationRule>;
  updateAutomationRule(id: number | string, rule: Partial<AutomationRule>): Promise<AutomationRule>;
  deleteAutomationRule(id: number | string): Promise<void>;
  
  // Responses & AI
  getUserAiResponses(userId: number | string, limit?: number): Promise<Response[]>;
  getAiResponse(id: number | string): Promise<Response | undefined>;
  createAiResponse(response: InsertResponse): Promise<Response>;
  updateAiResponse(id: number | string, response: Partial<Response>): Promise<Response>;
  
  // Credit & Billing
  getUserCreditTransactions(userId: number | string): Promise<CreditTransaction[]>;
  createCreditTransaction(transaction: InsertCreditTransaction): Promise<CreditTransaction>;
  addCreditsToUser(userId: number | string, amount: number, description: string): Promise<void>;
  getCreditsGivenSince(userId: number | string, since: Date): Promise<number>;
  updateUserCredits(userId: number | string, credits: number): Promise<void>;
  deductUserCreditsAtomic(userId: number | string, amount: number): Promise<{ ok: boolean; creditsRemaining: number }>;
  acceptResponseAndCharge(input: {
    responseId: number; userId: number; cost: number; update: Record<string, any>; description: string;
  }): Promise<AcceptChargeResult>;
  getUserCreditBalance(userId: number | string): Promise<number>;
  getUserSubscription(userId: number | string): Promise<Subscription | undefined>;
  updateUserStripeInfo(userId: number | string, info: { customerId?: string, subscriptionId?: string }): Promise<void>;
  updateUserStripeCustomerId(userId: number | string, customerId: string): Promise<void>;
  
  // Credit Packages
  getAllCreditPackages(): Promise<CreditPackage[]>;
  getCreditPackage(id: string): Promise<CreditPackage | undefined>;
  getCreditPackages(): Promise<CreditPackage[]>;
  createCreditPackage(pkg: InsertCreditPackage): Promise<CreditPackage>;
  getUserRecentCreditTransactions(userId: number | string, days: number): Promise<CreditTransaction[]>;
  getCreditSalesStats(): Promise<any>;

  // Business Profile / Establishment
  getBusinessProfile(userId: number | string): Promise<Establishment | undefined>;
  createBusinessProfile(profile: InsertEstablishment): Promise<Establishment>;
  
  // Sentiment
  createSentimentAnalysis(data: any): Promise<any>;
  
  // Audit
  createAuditLog(log: any): Promise<void>;
  
  // Agency
  getAgencyInvitationByToken(token: string): Promise<any>;
  acceptAgencyInvitation(token: string, userId: number | string): Promise<void>;
  getAgencyMembers(agencyId: number | string, on?: Reader): Promise<any[]>;
  getAgencyMemberCount(agencyId: number | string): Promise<{ total: number }>;
  getAgencyInvitations(agencyId: number | string, on?: Reader): Promise<any[]>;
  getAgencyMemberEmails(agencyId: number | string, on?: Reader): Promise<string[]>;
  inviteAgencyMember(agencyId: number | string, email: string, role: string, invitedBy: number | string, on?: Pick<typeof db, "insert">): Promise<any>;
  getOrCreateOwnAgency(user: User): Promise<number>;
  lockAgencyTeam(tx: { execute: (query: any) => Promise<any> }, agencyId: number): Promise<void>;
  
  // Corporate Social
  getCorporateSocialAccounts(): Promise<any[]>;
  getCorporateSocialAccountsByPlatforms(platforms: string[]): Promise<any[]>;
  getCorporateSocialAccount(id: string): Promise<any>;
  saveCorporateSocialAccount(account: any): Promise<void>;
  updateCorporateSocialAccount(id: string, updates: any): Promise<void>;
  deleteCorporateSocialAccount(id: string): Promise<void>;
  createCorporatePost(post: any): Promise<void>;
  getCorporatePosts(params: { page: number, limit: number }): Promise<any[]>;
  getCorporateSocialStats(): Promise<any>;
  
  // Referral
  getReferralByCode(code: string): Promise<Referral | undefined>;
  createReferral(referral: InsertReferral): Promise<Referral>;
  updateReferral(id: number, updates: Partial<Referral>): Promise<void>;
  updateReferralStatus(id: number, status: string, newUserId?: string): Promise<void>;
  createReferralReward(reward: InsertReferralReward): Promise<void>;
  getReferralStats(userId: string | number): Promise<any>;
  getReferralsByUser(userId: string | number): Promise<Referral[]>;
  getReferralRewardsByUser(userId: string | number): Promise<ReferralReward[]>;
  
  // Stats
  getSystemStats(): Promise<any>;
  getUserStats(userId: number | string): Promise<any>;
  
  // CSV Uploads
  createCsvUpload(data: any): Promise<any>;
  getCsvUpload(id: string): Promise<any>;

  // Quality Feedback
  createQualityFeedback(feedback: InsertQualityFeedback): Promise<QualityFeedback>;
  getQualityFeedback(userId?: number | string, since?: Date): Promise<QualityFeedback[]>;

  // OAuth State methods
  createOAuthState(state: InsertOAuthState): Promise<OAuthState>;
  getOAuthState(state: string): Promise<OAuthState | undefined>;
  deleteOAuthState(state: string): Promise<void>;
  cleanupExpiredOAuthStates(): Promise<number>;
}

export class DatabaseStorage implements IStorage {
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

  async getAllUsersForAdmin(): Promise<User[]> {
    return await db.select().from(users);
  }

  async getAdminUsers(): Promise<User[]> {
    return await db.select().from(users).where(
      or(
        eq(users.isAdmin, true),
        eq(users.isSuperAdmin, true)
      )
    );
  }

  // Auth
  async setPasswordResetToken(userId: number, token: string | null, expires: Date | null): Promise<void> {
    await db.update(users).set({
      passwordResetToken: token,
      passwordResetExpires: expires
    }).where(eq(users.id, userId));
  }

  async getUserByPasswordResetToken(token: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.passwordResetToken, token));
    return user;
  }

  async resetUserPassword(userId: number, password: string): Promise<void> {
    await db.update(users).set({
      password,
      passwordResetToken: null,
      passwordResetExpires: null
    }).where(eq(users.id, userId));
  }

  async getUserByEmailVerificationToken(token: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.emailVerificationToken, token));
    return user;
  }

  // Leads
  async getLeads(offset: number, limit: number): Promise<Lead[]> {
    return await db.select().from(leads).limit(limit).offset(offset);
  }

  async getLeadsCount(): Promise<number> {
    const [result] = await db.select({ count: sql<number>`count(*)` }).from(leads);
    return Number(result.count);
  }

  async createLead(lead: InsertLead): Promise<Lead> {
    const [newLead] = await db.insert(leads).values(lead).returning();
    return newLead;
  }

  async updateLead(id: number | string, leadData: Partial<Lead>): Promise<Lead> {
    const [updatedLead] = await db.update(leads).set(leadData).where(eq(leads.id, Number(id))).returning();
    return updatedLead;
  }

  async deleteLead(id: number | string): Promise<void> {
    await db.delete(leads).where(eq(leads.id, Number(id)));
  }

  async checkLeadExists(email: string): Promise<boolean> {
    // Optimized check using simple select 1
    const [lead] = await db.select({ id: leads.id }).from(leads).where(eq(leads.email, email)).limit(1);
    return !!lead;
  }

  async searchLeads(query: string): Promise<Lead[]> {
    return await db.select().from(leads).where(
      or(
        ilike(leads.companyName, `%${query}%`),
        ilike(leads.email, `%${query}%`),
        ilike(leads.contactName, `%${query}%`)
      )
    ).limit(50); // Add limit to prevent massive results
  }

  async getLeadsByStatus(status: string): Promise<Lead[]> {
    return await db.select().from(leads).where(eq(leads.status, status));
  }

  async importLeadsFromCSV(csvData: any[]): Promise<{ imported: number; skipped: number; errors: string[] }> {
    // This method processes row by row for safety, but could be batch inserted for performance
    const rowPromises = csvData.map(async (row, index) => {
      try {
        if (!row.email || !row.companyName) return { status: 'error', error: `Linha ${index + 1}: falta email ou nome da empresa` };
        
        // Validação de email
        const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
        if (!emailRegex.test(row.email.trim())) {
          return { status: 'error', error: `Linha ${index + 1}: Email inválido (${row.email})` };
        }

        const exists = await this.checkLeadExists(row.email);
        if (exists) return { status: 'skipped' };
        await this.createLead({
          companyName: row.companyName,
          contactName: row.contactName || '',
          email: row.email.toLowerCase().trim(),
          phone: row.phone || '',
          website: row.website || '',
          industry: row.industry || '',
          region: row.region || '',
          businessType: row.businessType || '',
          source: 'csv',
          status: 'novo',
          emailStatus: 'pending',
        });
        return { status: 'imported' };
      } catch (error) {
        return { status: 'error', error: `Erro na linha ${index + 1}: ${error}` };
      }
    });
    const results = await Promise.allSettled(rowPromises);
    return results.filter(result => result.status === 'fulfilled').map(result => (result as PromiseFulfilledResult<any>).value).reduce((acc, result) => {
      if (result.status === 'imported') acc.imported++;
      else if (result.status === 'skipped') acc.skipped++;
      else if (result.status === 'error') acc.errors.push(result.error);
      return acc;
    }, { imported: 0, skipped: 0, errors: [] as string[] });
  }

  async exportLeadsToCSV(): Promise<string> {
    const allLeads = await db.select().from(leads);
    if (allLeads.length === 0) return "";
    
    const headers = Object.keys(allLeads[0]).join(",");
    const rows = allLeads.map(l => Object.values(l).map(v => typeof v === 'string' ? `"${v}"` : v).join(","));
    return [headers, ...rows].join("\n");
  }

  async getLeadsForEmailSequence(): Promise<Lead[]> {
    return await db.select().from(leads).where(
      or(
        eq(leads.emailStatus, 'pending'),
        eq(leads.emailStatus, 'first_sent'),
        eq(leads.emailStatus, 'second_sent')
      )
    );
  }

  async updateLeadEmailStatus(id: number | string, status: string, date?: Date): Promise<void> {
    const updateData: any = { emailStatus: status };
    if (date) {
      if (status === 'first_sent') updateData.firstEmailSentAt = date;
      if (status === 'second_sent') updateData.secondEmailSentAt = date;
      if (status === 'third_sent') updateData.thirdEmailSentAt = date;
    }
    await db.update(leads).set(updateData).where(eq(leads.id, Number(id)));
  }

  async getLeadsByEmailStatus(status: string): Promise<Lead[]> {
    return await db.select().from(leads).where(eq(leads.emailStatus, status));
  }

  // Automation Rules
  async getAutomationRules(userId: number | string): Promise<AutomationRule[]> {
    return await db.select().from(automationRules).where(eq(automationRules.userId, Number(userId)));
  }

  async createAutomationRule(rule: InsertAutomationRule): Promise<AutomationRule> {
    const [newRule] = await db.insert(automationRules).values(rule).returning();
    return newRule;
  }

  async updateAutomationRule(id: number | string, rule: Partial<AutomationRule>): Promise<AutomationRule> {
    const [updatedRule] = await db.update(automationRules).set(rule).where(eq(automationRules.id, Number(id))).returning();
    return updatedRule;
  }

  async deleteAutomationRule(id: number | string): Promise<void> {
    await db.delete(automationRules).where(eq(automationRules.id, Number(id)));
  }

  // Responses & AI
  async getUserAiResponses(userId: number | string, limit: number = 100): Promise<Response[]> {
    return await db.select().from(responses).where(eq(responses.userId, Number(userId))).limit(limit).orderBy(desc(responses.createdAt));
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

  // Credit & Billing
  async getUserCreditTransactions(userId: number | string): Promise<CreditTransaction[]> {
    return await db.select().from(creditTransactions).where(eq(creditTransactions.userId, Number(userId))).orderBy(desc(creditTransactions.createdAt));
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

  async addCreditsToUser(userId: number | string, amount: number, description: string): Promise<void> {
    // Use atomic update
    await db.update(users)
      .set({ credits: sql`${users.credits} + ${amount}` })
      .where(eq(users.id, Number(userId)));
      
    await this.createCreditTransaction({
      userId: Number(userId),
      type: 'bonus',
      amount,
      description
    });
  }

  async updateUserCredits(userId: number | string, credits: number): Promise<void> {
    await db.update(users).set({ credits }).where(eq(users.id, Number(userId)));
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

  async getUserSubscription(userId: number | string): Promise<Subscription | undefined> {
    const [sub] = await db.select().from(subscriptions).where(eq(subscriptions.userId, Number(userId)));
    return sub;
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

  // Credit Packages
  async getAllCreditPackages(): Promise<CreditPackage[]> {
    return await db.select().from(creditPackages).orderBy(creditPackages.sortOrder);
  }

  async getCreditPackages(): Promise<CreditPackage[]> {
    return this.getAllCreditPackages();
  }

  async getCreditPackage(id: string): Promise<CreditPackage | undefined> {
    const [pkg] = await db.select().from(creditPackages).where(eq(creditPackages.id, id));
    return pkg;
  }

  async createCreditPackage(pkg: InsertCreditPackage): Promise<CreditPackage> {
      // Generate ID if missing (assuming not strictly auto-generated by DB for text PK)
      const pkgWithId = { ...pkg };
      if (!pkgWithId.id) {
         pkgWithId.id = pkg.name ? pkg.name.toLowerCase().replace(/\s+/g, '-') : Math.random().toString(36).substr(2, 8);
      }
      const [newPkg] = await db.insert(creditPackages).values(pkgWithId).returning();
      return newPkg;
  }

  async getUserRecentCreditTransactions(userId: number | string, days: number): Promise<CreditTransaction[]> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - days);
    
    return await db.select().from(creditTransactions)
      .where(and(
        eq(creditTransactions.userId, Number(userId)),
        sql`${creditTransactions.createdAt} >= ${cutoffDate}`
      ))
      .orderBy(desc(creditTransactions.createdAt));
  }

  async getCreditSalesStats(): Promise<any> {
    const sales = await db.select().from(creditTransactions).where(eq(creditTransactions.type, 'upsell'));
    const totalSales = sales.length;
    const totalCredits = sales.reduce((sum, tx) => sum + (tx.amount || 0), 0);
    return {
        totalSales,
        totalCredits,
        totalRevenue: 0,
        topPackages: []
    };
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

  // Sentiment
  async createSentimentAnalysis(data: any): Promise<any> {
    // For now, just logging or fake saving if table doesn't exist
    return { ...data, id: Date.now() };
  }

  // Audit
  async createAuditLog(log: any): Promise<void> {
    // Ideally insert into an audit_logs table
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

  async getAgencyMemberCount(agencyId: number | string): Promise<{ total: number }> {
    const members = await this.getAgencyMembers(agencyId);
    return { total: members.length };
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

  // Corporate Social
  async getCorporateSocialAccounts(): Promise<any[]> {
    return await db.select().from(corporateSocialAccounts);
  }

  async getCorporateSocialAccountsByPlatforms(platforms: string[]): Promise<any[]> {
    const accounts = await this.getCorporateSocialAccounts();
    return accounts.filter(acc => platforms.includes(acc.platform));
  }

  async getCorporateSocialAccount(id: string): Promise<any> {
    const [account] = await db.select().from(corporateSocialAccounts).where(eq(corporateSocialAccounts.id, id));
    return account;
  }

  async saveCorporateSocialAccount(account: any): Promise<void> {
    const existing = await this.getCorporateSocialAccount(account.id || "0");
    if (existing || (account.id && await this.getCorporateSocialAccount(account.id))) {
       await this.updateCorporateSocialAccount(account.id || existing.id, account);
    } else {
       if (!account.id) account.id = Math.random().toString(36).substring(7);
       await db.insert(corporateSocialAccounts).values(account);
    }
  }

  async updateCorporateSocialAccount(id: string, updates: any): Promise<void> {
    await db.update(corporateSocialAccounts).set(updates).where(eq(corporateSocialAccounts.id, id));
  }

  async deleteCorporateSocialAccount(id: string): Promise<void> {
    await db.delete(corporateSocialAccounts).where(eq(corporateSocialAccounts.id, id));
  }

  async createCorporatePost(post: any): Promise<void> {
    if (!post.id) post.id = Math.random().toString(36).substring(7);
    await db.insert(corporatePosts).values(post);
  }

  async getCorporatePosts(params: { page: number, limit: number }): Promise<any[]> {
    return await db.select().from(corporatePosts).limit(params.limit).offset((params.page - 1) * params.limit).orderBy(desc(corporatePosts.createdAt));
  }

  async getCorporateSocialStats(): Promise<any> {
    return {
      connectedAccounts: (await this.getCorporateSocialAccounts()).length,
      totalPosts: 0,
      engagement: 0
    };
  }

  // Referral
  async getReferralByCode(code: string): Promise<Referral | undefined> {
    const [referral] = await db.select().from(referrals).where(eq(referrals.referralCode, code));
    return referral;
  }

  async createReferral(referral: InsertReferral): Promise<Referral> {
    const [newReferral] = await db.insert(referrals).values(referral).returning();
    return newReferral;
  }

  async updateReferral(id: number, updates: Partial<Referral>): Promise<void> {
    await db.update(referrals).set(updates).where(eq(referrals.id, id));
  }

  async updateReferralStatus(id: number, status: string, newUserId?: string): Promise<void> {
    const updates: Partial<Referral> = { status };
    if (newUserId) {
        updates.referredUserId = Number(newUserId);
    }
    if (status === 'completed') {
        updates.completedAt = new Date();
    }
    await db.update(referrals).set(updates).where(eq(referrals.id, id));
  }

  async createReferralReward(reward: InsertReferralReward): Promise<void> {
    await db.insert(referralRewards).values(reward);
  }

  async getReferralStats(userId: string | number): Promise<any> {
    const refs = await this.getReferralsByUser(userId);
    const rewards = await this.getReferralRewardsByUser(userId);
    
    return {
        totalInvites: refs.length,
        pendingInvites: refs.filter(r => r.status === 'pending').length,
        completedInvites: refs.filter(r => r.status === 'completed').length,
        totalCreditsEarned: rewards.reduce((acc, r) => acc + r.credits, 0)
    };
  }

  async getReferralsByUser(userId: string | number): Promise<Referral[]> {
    return await db.select().from(referrals).where(eq(referrals.referrerId, Number(userId)));
  }

  async getReferralRewardsByUser(userId: string | number): Promise<ReferralReward[]> {
    return await db.select().from(referralRewards).where(eq(referralRewards.userId, Number(userId)));
  }

  // Stats
  async getSystemStats(): Promise<any> {
    const usersCount = (await db.select({ count: sql<number>`count(*)` }).from(users))[0].count;
    const leadsCount = await this.getLeadsCount();
    return {
      users: Number(usersCount),
      leads: leadsCount,
      revenue: 0
    };
  }

  async getUserStats(userId: number | string): Promise<any> {
    const user = await this.getUser(userId);
    return {
      credits: user?.credits || 0,
      plan: user?.selectedPlan
    };
  }

  // CSV Uploads
  private csvUploads = new Map<string, any>();
  
  async createCsvUpload(data: any): Promise<any> {
    const id = Math.random().toString(36).substring(7);
    const upload = { ...data, id, createdAt: new Date() };
    this.csvUploads.set(id, upload);
    return upload;
  }

  async getCsvUpload(id: string): Promise<any> {
    return this.csvUploads.get(id);
  }

  // Quality Feedback
  async createQualityFeedback(feedback: InsertQualityFeedback): Promise<QualityFeedback> {
    const [entry] = await db.insert(qualityFeedback).values(feedback).returning();
    return entry;
  }

  async getQualityFeedback(userId?: number | string, since?: Date): Promise<QualityFeedback[]> {
    const conditions = [];
    if (userId) conditions.push(eq(qualityFeedback.userId, Number(userId)));
    if (since) conditions.push(gte(qualityFeedback.createdAt, since));

    return await db.select()
      .from(qualityFeedback)
      .where(and(...conditions))
      .orderBy(desc(qualityFeedback.createdAt));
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
