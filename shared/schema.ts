
import { pgTable, text, serial, integer, boolean, timestamp, jsonb, decimal, date, index, uniqueIndex } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { encryptedText } from "./encrypted-text.js";

// Foreign keys live in SQL migrations (migrations/20261117_01_foreign_keys_not_valid.sql, RJ-1.4),
// not in this file. Any new column that points to another table needs its FK in a new migration.

// --- Users & Auth ---
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  // Clerk user id (claims.sub). Links the Clerk identity to this row (RJ-1.1).
  clerkUserId: text("clerk_user_id"),
  email: text("email").notNull().unique(),
  password: text("password").notNull(),
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(),
  companyName: text("company_name"),
  companyAddress: text("company_address"),
  phone: text("phone"),
  nif: text("nif"),
  role: text("role").default("user"),
  
  // Status & Permissions
  isActive: boolean("is_active").default(true),
  isAdmin: boolean("is_admin").default(false),
  isSuperAdmin: boolean("is_super_admin").default(false),
  isAgencyOwner: boolean("is_agency_owner").default(false),
  // Conta-sandbox do modo "Ver como cliente" (migrations/20261117_06_sandboxes.sql).
  isSandbox: boolean("is_sandbox").default(false).notNull(),
  // RJ-13.5: recebe o relatório semanal por email.
  weeklyReport: boolean("weekly_report").default(true).notNull(),
  emailVerified: boolean("email_verified").default(false),
  
  // Relations
  agencyId: integer("agency_id"), 
  
  // Subscription & Billing
  credits: integer("credits").default(0),
  selectedPlan: text("selected_plan").default("trial"),
  subscriptionPlan: text("subscription_plan").default("trial"),
  stripeCustomerId: text("stripe_customer_id"),
  stripeSubscriptionId: text("stripe_subscription_id"),
  // RJ-3.2: estado da subscrição no Stripe e cancelamento agendado para o fim do período.
  subscriptionStatus: text("subscription_status"),
  cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
  currentPeriodStart: timestamp("current_period_start"),
  currentPeriodEnd: timestamp("current_period_end"),
  creditsUsedThisPeriod: integer("credits_used_this_period").default(0),
  
  // Tokens
  emailVerificationToken: text("email_verification_token"),
  passwordResetToken: text("password_reset_token"),
  passwordResetExpires: timestamp("password_reset_expires"),
  
  // Meta
  profileImageUrl: text("profile_image_url"),
  lastLoginAt: timestamp("last_login_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => {
  return {
    emailIdx: uniqueIndex("email_idx").on(table.email),
    clerkUserIdx: uniqueIndex("users_clerk_user_id_unique").on(table.clerkUserId),
    stripeCustomerIdx: index("stripe_customer_idx").on(table.stripeCustomerId),
  };
});

// --- Agencies ---
export const agencies = pgTable("agencies", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  ownerId: integer("owner_id").notNull(),
  logoUrl: text("logo_url"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const agencyMembers = pgTable("agency_members", {
  id: serial("id").primaryKey(),
  agencyId: integer("agency_id").notNull(),
  userId: integer("user_id").notNull(),
  role: text("role").default("member"), // admin, member
  status: text("status").default("active"), // active, pending, suspended
  permissions: text("permissions"), // JSON string or comma separated
  invitedBy: integer("invited_by"),
  joinedAt: timestamp("joined_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => {
  return {
    agencyUserIdx: index("agency_user_idx").on(table.agencyId, table.userId),
  };
});

export const agencyInvitations = pgTable("agency_invitations", {
  id: serial("id").primaryKey(),
  agencyId: integer("agency_id").notNull(),
  email: text("email").notNull(),
  firstName: text("first_name"),
  lastName: text("last_name"),
  role: text("role").default("member"),
  token: text("token").notNull(),
  status: text("status").default("pending"), 
  invitedBy: integer("invited_by").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  acceptedAt: timestamp("accepted_at"),
  acceptedBy: integer("accepted_by"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => {
  return {
    tokenIdx: index("token_idx").on(table.token),
    emailAgencyIdx: index("email_agency_idx").on(table.email, table.agencyId),
  };
});

export const agencyAdminDelegations = pgTable("agency_admin_delegations", {
  id: serial("id").primaryKey(),
  agencyId: integer("agency_id").notNull(),
  delegatedBy: integer("delegated_by").notNull(),
  delegatedTo: integer("delegated_to").notNull(),
  type: text("type").notNull(), // temporary, permanent
  status: text("status").default("active"),
  startDate: timestamp("start_date").defaultNow(),
  endDate: timestamp("end_date"),
  permissions: jsonb("permissions"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// --- Business & Reviews ---
export const establishments = pgTable("establishments", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  name: text("name").notNull(),
  logoUrl: text("logo_url"),
  website: text("website"),
  keywords: jsonb("keywords").$type<string[]>(),
  type: text("type"),
  brandTone: text("brand_tone"),
  responseGuidelines: text("response_guidelines"),
  forbiddenPhrases: text("forbidden_phrases"),
  platformIds: jsonb("platform_ids"), 
  // RJ-13.1: código do endereço de reclamações (reclamacoes-<código>@suporte.responderja.pt).
  complaintsToken: text("complaints_token").unique(),
  // Ligação das reclamações por regra no email do negócio (migrations/20261208_01).
  complaintsForwardCode: text("complaints_forward_code"),
  complaintsLastInboundAt: timestamp("complaints_last_inbound_at", { withTimezone: true }),
  complaintsTestSentAt: timestamp("complaints_test_sent_at", { withTimezone: true }),
  complaintsTestReceivedAt: timestamp("complaints_test_received_at", { withTimezone: true }),
  // RJ-16.3: página pública de pedido de avaliações (/avaliar/<código>), ligações e mensagem.
  reviewPageToken: text("review_page_token").unique(),
  reviewLinks: jsonb("review_links").$type<Record<string, string>>(),
  reviewMessage: text("review_message"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => {
  return {
    userIdIdx: index("establishment_user_id_idx").on(table.userId),
  };
});

export const reviews = pgTable("reviews", {
  id: serial("id").primaryKey(),
  establishmentId: integer("establishment_id"),
  platform: text("platform").notNull(),
  externalId: text("external_id"),
  // Nome completo no Google (accounts/…/locations/…/reviews/…): é o que a API pede para responder.
  externalName: text("external_name"),
  authorName: text("author_name"),
  rating: integer("rating"),
  reviewText: text("review_text"),
  language: text("language"),
  sentiment: text("sentiment"),
  // RJ-4.3: temas que o cliente refere (vêm da mesma chamada à IA que gera a resposta).
  keywords: jsonb("keywords").$type<string[]>(),
  // RJ-3.4: quando as regras de automação já viram esta review.
  automationCheckedAt: timestamp("automation_checked_at", { withTimezone: true }),
  // Quando saiu o aviso no telemóvel (cada avaliação avisa uma só vez).
  notifiedAt: timestamp("notified_at", { withTimezone: true }),
  reviewDate: timestamp("review_date"),
  externalResponseText: text("external_response_text"),
  externalResponseAt: timestamp("external_response_at"),
  // RJ-16.2: «avaliacao» ou «comentario» (comentário numa publicação do Instagram ou do Facebook).
  kind: text("kind").notNull().default("avaliacao"),
  // Publicação onde o comentário foi feito: { id, text, permalink, date }.
  postContext: jsonb("post_context").$type<{ id: string; text: string; permalink: string | null; date: string | null }>(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => {
  return {
    estIdIdx: index("review_establishment_id_idx").on(table.establishmentId),
    externalUnique: uniqueIndex("reviews_establishment_platform_external_unique").on(table.establishmentId, table.platform, table.externalId),
  };
});

export const responses = pgTable("responses", {
  id: serial("id").primaryKey(),
  reviewId: integer("review_id"),
  userId: integer("user_id").notNull(),
  variationNumber: integer("variation_number"),
  responseText: text("response_text").notNull(),
  tone: text("tone"),
  language: text("language"),
  originalMessage: text("original_message"),
  responseType: text("response_type"), 
  
  // Context
  customerName: text("customer_name"),
  visitDate: text("visit_date"),
  product: text("product"),
  location: text("location"),
  
  // Metadata
  creditsUsed: integer("credits_used").default(1),
  aiModel: text("ai_model"),
  isSelected: boolean("is_selected").default(false),
  isPublished: boolean("is_published").default(false),
  publishedAt: timestamp("published_at"),
  approvalStatus: text("approval_status").default("pending"), // pending, approved, edited, discarded
  originalResponseText: text("original_response_text"),
  editCount: integer("edit_count").default(0),
  attemptsCount: integer("attempts_count").default(1),
  approvedAt: timestamp("approved_at"),
  learningMeta: jsonb("learning_meta"),
  
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => {
  return {
    userResponsesIdx: index("user_responses_idx").on(table.userId),
    reviewResponseIdx: index("review_response_idx").on(table.reviewId),
  };
});

export const responseLearningPatterns = pgTable("response_learning_patterns", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  language: text("language").notNull(),
  tone: text("tone").notNull(),
  sentiment: text("sentiment").notNull(),
  openingStyle: text("opening_style"),
  closingStyle: text("closing_style"),
  preferredPhrases: jsonb("preferred_phrases"),
  avoidedPhrases: jsonb("avoided_phrases"),
  editCount: integer("edit_count").default(1),
  lastEditedAt: timestamp("last_edited_at").defaultNow().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => {
  return {
    learningLookupIdx: index("learning_lookup_idx").on(table.userId, table.language, table.tone, table.sentiment),
  };
});

export const responseTemplates = pgTable("response_templates", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  name: text("name").notNull(),
  content: text("content").notNull(),
  tone: text("tone"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// --- Automation Rules ---
export const automationRules = pgTable("automation_rules", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  name: text("name").notNull(),
  platform: text("platform").notNull(),
  isActive: boolean("is_active").default(true),
  trigger: jsonb("trigger").notNull(), // { type, value, condition }
  action: jsonb("action").notNull(),   // { type, template, delay }
  createdAt: timestamp("created_at").defaultNow().notNull(),
  lastTriggered: timestamp("last_triggered"),
  triggerCount: integer("trigger_count").default(0),
}, (table) => {
  return {
    userRulesIdx: index("user_automation_rules_idx").on(table.userId),
  };
});

// --- Credits & Billing ---
export const creditTransactions = pgTable("credit_transactions", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  type: text("type").notNull(), // usage, purchase, bonus, refund, upsell
  amount: integer("amount").notNull(), 
  description: text("description"),
  relatedResponseId: integer("related_response_id"),
  stripePaymentId: text("stripe_payment_id"),
  stripePaymentIntentId: text("stripe_payment_intent_id"),
  packageId: text("package_id"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => {
  return {
    userTxIdx: index("user_credit_tx_idx").on(table.userId),
    createdAtIdx: index("credit_tx_created_at_idx").on(table.createdAt),
  };
});

export const creditPackages = pgTable("credit_packages", {
  id: text("id").primaryKey(), 
  name: text("name").notNull(),
  slug: text("slug"),
  description: text("description"),
  credits: integer("credits").notNull(),
  price: decimal("price", { precision: 10, scale: 2 }).notNull(),
  originalPrice: decimal("original_price", { precision: 10, scale: 2 }),
  discount: integer("discount"),
  features: jsonb("features"),
  isPopular: boolean("is_popular").default(false),
  isActive: boolean("is_active").default(true),
  sortOrder: integer("sort_order").default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const subscriptionPlans = pgTable("subscription_plans", {
  id: text("id").primaryKey(), 
  name: text("name").notNull(),
  slug: text("slug").notNull(),
  description: text("description"),
  priceMonthly: decimal("price_monthly", { precision: 10, scale: 2 }).notNull(),
  priceYearly: decimal("price_yearly", { precision: 10, scale: 2 }).notNull(),
  monthlyResponses: integer("monthly_responses").notNull(),
  maxLocations: integer("max_locations").default(1),
  maxUsers: integer("max_users").default(1),
  features: jsonb("features"),
  byokSupported: boolean("byok_supported").default(false),
  hasApiAccess: boolean("has_api_access").default(false),
  hasPrioritySupport: boolean("has_priority_support").default(false),
  isActive: boolean("is_active").default(true),
  orderIndex: integer("order_index").default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const subscriptions = pgTable("subscriptions", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  planType: text("plan_type").notNull(),
  status: text("status").default("active"),
  currentPeriodStart: timestamp("current_period_start"),
  currentPeriodEnd: timestamp("current_period_end"),
  stripeSubscriptionId: text("stripe_subscription_id"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => {
  return {
    userSubIdx: index("user_subscription_idx").on(table.userId),
  };
});

// --- Leads & CRM ---
export const leads = pgTable("leads", {
  id: serial("id").primaryKey(),
  companyName: text("company_name").notNull(),
  contactName: text("contact_name"),
  email: text("email").notNull(),
  phone: text("phone"),
  website: text("website"),
  industry: text("industry"),
  region: text("region"),
  businessType: text("business_type"),
  source: text("source").default("manual"),
  status: text("status").default("novo"), 
  
  // Email Automation
  emailStatus: text("email_status").default("pending"),
  firstEmailSentAt: timestamp("first_email_sent_at"),
  secondEmailSentAt: timestamp("second_email_sent_at"),
  thirdEmailSentAt: timestamp("third_email_sent_at"),
  
  // Scoring
  leadScore: integer("lead_score").default(0),
  aiConfidence: decimal("ai_confidence", { precision: 5, scale: 2 }),
  
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => {
  return {
    leadEmailIdx: index("lead_email_idx").on(table.email),
    leadStatusIdx: index("lead_status_idx").on(table.status),
    emailStatusIdx: index("email_status_idx").on(table.emailStatus),
  };
});

export const emailSequences = pgTable("email_sequences", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  status: text("status").default("pending"),
  scheduledAt: timestamp("scheduled_at").notNull(),
  sentAt: timestamp("sent_at"),
  templateId: text("template_id"),
  errorMessage: text("error_message"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => {
  return {
    userSeqIdx: index("user_email_sequence_idx").on(table.userId),
    scheduledAtIdx: index("email_sequence_scheduled_idx").on(table.scheduledAt),
  };
});

// (RJ-5.1: as tabelas do módulo de faturação/AT simulado saíram do código; ficam na base de dados até à RJ-7.3.)






// --- Referrals ---
export const referrals = pgTable("referrals", {
  id: serial("id").primaryKey(),
  referrerId: integer("referrer_id").notNull(),
  referredUserId: integer("referred_user_id"),
  referralCode: text("referral_code").notNull().unique(),
  email: text("email"),
  status: text("status").default("pending"),
  rewardAmount: integer("reward_amount").default(0),
  creditsEarned: integer("credits_earned").default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  completedAt: timestamp("completed_at"),
}, (table) => {
  return {
    referrerIdx: index("referrer_idx").on(table.referrerId),
    referralCodeIdx: uniqueIndex("referral_code_idx").on(table.referralCode),
  };
});

export const referralRewards = pgTable("referral_rewards", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  referralId: integer("referral_id").notNull(),
  type: text("type").notNull(), // 'signup_bonus', 'referrer_bonus'
  credits: integer("credits").notNull(),
  description: text("description"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// --- Content & Social ---
export const pageContents = pgTable("page_contents", {
  id: serial("id").primaryKey(),
  pageKey: text("page_key").notNull().unique(),
  title: text("title"),
  content: text("content"), // JSON string
  metadata: jsonb("metadata"),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const corporateSocialAccounts = pgTable("corporate_social_accounts", {
  id: text("id").primaryKey(),
  platform: text("platform").notNull(),
  username: text("username").notNull(),
  accessToken: text("access_token").notNull(),
  refreshToken: text("refresh_token"),
  tokenExpiresAt: timestamp("token_expires_at"),
  followerCount: integer("follower_count").default(0),
  isConnected: boolean("is_connected").default(true),
  isActive: boolean("is_active").default(true),
  profileImageUrl: text("profile_image_url"),
  lastSync: timestamp("last_sync").defaultNow(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const socialPlatformConnections = pgTable("social_platform_connections", {
  id: serial("id").primaryKey(),
  userExternalId: text("user_external_id").notNull(), // Clerk user ID
  userId: integer("user_id"), // users.id (RJ-1.1); backfilled by scripts/backfill-rj11.mjs
  establishmentId: integer("establishment_id"),
  platform: text("platform").notNull(),
  status: text("status").default("connected"),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  tokenExpiresAt: timestamp("token_expires_at"),
  meta: jsonb("meta"),
  lastSyncAt: timestamp("last_sync_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => {
  return {
    userPlatformIdx: uniqueIndex("social_platform_user_unique").on(table.userExternalId, table.platform, table.establishmentId),
    platformIdx: index("social_platform_platform_idx").on(table.platform),
  };
});

export const oauthStates = pgTable("oauth_states", {
  id: serial("id").primaryKey(),
  state: text("state").notNull(),
  userExternalId: text("user_external_id").notNull(),
  userId: integer("user_id"), // users.id (RJ-1.1)
  platform: text("platform").notNull(),
  establishmentId: integer("establishment_id"),
  meta: jsonb("meta"),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => {
  return {
    stateIdx: uniqueIndex("oauth_states_state_unique").on(table.state),
    expiresIdx: index("oauth_states_expires_idx").on(table.expiresAt),
  };
});

export const corporatePosts = pgTable("corporate_posts", {
  id: text("id").primaryKey(),
  content: text("content"),
  mediaUrls: jsonb("media_urls"),
  platforms: jsonb("platforms"),
  publishResults: jsonb("publish_results"),
  status: text("status").default("draft"),
  scheduledFor: timestamp("scheduled_for"),
  publishedAt: timestamp("published_at"),
  createdBy: integer("created_by"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// --- Quality Feedback ---
export const qualityFeedback = pgTable("quality_feedback", {
  id: serial("id").primaryKey(),
  responseId: integer("response_id"), // Linked to responses
  userId: integer("user_id").notNull(),
  rating: integer("rating").notNull(),
  sentiment: text("sentiment").notNull(),
  categories: text("categories"), // JSON string
  improvements: text("improvements"), // JSON string
  comment: text("comment"),
  isUseful: boolean("is_useful"),
  platform: text("platform"),
  responseTime: integer("response_time"), // milliseconds
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// --- Sessions ---
export const sessions = pgTable("session", {
  sid: text("sid").primaryKey(),
  sess: jsonb("sess").notNull(),
  expire: timestamp("expire", { precision: 6 }).notNull(),
});

// Export aliases
export const creditPacks = creditPackages;

// Zod Schemas
export const insertUserSchema = createInsertSchema(users);
export const insertAgencySchema = createInsertSchema(agencies);
export const insertEstablishmentSchema = createInsertSchema(establishments);
export const insertReviewSchema = createInsertSchema(reviews);
export const insertResponseSchema = createInsertSchema(responses);
export const insertCreditTransactionSchema = createInsertSchema(creditTransactions);
export const insertCreditPackageSchema = createInsertSchema(creditPackages);
export const insertReferralSchema = createInsertSchema(referrals);
export const insertReferralRewardSchema = createInsertSchema(referralRewards);
export const insertLeadSchema = createInsertSchema(leads);
export const insertSubscriptionSchema = createInsertSchema(subscriptions);
export const insertEmailSequenceSchema = createInsertSchema(emailSequences);
export const insertAutomationRuleSchema = createInsertSchema(automationRules);
export const insertQualityFeedbackSchema = createInsertSchema(qualityFeedback);

// Auth Specific Schemas
// Esquema explícito (o .pick() sobre o esquema gerado não compilava com esta versão do drizzle-zod).
export const registerUserSchema = z.object({
  email: z.string().email(),
  password: z.string(),
  firstName: z.string().optional(),
  lastName: z.string().optional(),
  companyName: z.string().optional(),
  nif: z.string().optional(),
});

export const loginUserSchema = z.object({
  email: z.string().email(),
  password: z.string(),
});

export const newRegisterSchema = registerUserSchema.extend({
  phone: z.string().optional(),
  companyAddress: z.string().optional()
});

export const newLoginSchema = loginUserSchema;

export const forgotPasswordSchema = z.object({
  email: z.string().email(),
});

export const resetPasswordSchema = z.object({
  token: z.string(),
  password: z.string().min(8),
});

// Types
export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
export type RegisterData = z.infer<typeof registerUserSchema>;
export type UpdateUser = Partial<InsertUser>;

export type Agency = typeof agencies.$inferSelect;
export type InsertAgency = typeof agencies.$inferInsert;

export type Establishment = typeof establishments.$inferSelect;
export type InsertEstablishment = typeof establishments.$inferInsert;

export type Review = typeof reviews.$inferSelect;
export type InsertReview = typeof reviews.$inferInsert;

export type Response = typeof responses.$inferSelect;
export type InsertResponse = typeof responses.$inferInsert;

export type CreditTransaction = typeof creditTransactions.$inferSelect;
export type InsertCreditTransaction = typeof creditTransactions.$inferInsert;

export type CreditPackage = typeof creditPackages.$inferSelect;
export type InsertCreditPackage = typeof creditPackages.$inferInsert;

export type Referral = typeof referrals.$inferSelect;
export type InsertReferral = typeof referrals.$inferInsert;

export type ReferralReward = typeof referralRewards.$inferSelect;
export type InsertReferralReward = typeof referralRewards.$inferInsert;

export type Lead = typeof leads.$inferSelect;
export type InsertLead = typeof leads.$inferInsert;




export type Subscription = typeof subscriptions.$inferSelect;
export type InsertSubscription = typeof subscriptions.$inferInsert;

export type EmailSequence = typeof emailSequences.$inferSelect;
export type InsertEmailSequence = typeof emailSequences.$inferInsert;

export type AutomationRule = typeof automationRules.$inferSelect;
export type InsertAutomationRule = typeof automationRules.$inferInsert;

export type QualityFeedback = typeof qualityFeedback.$inferSelect;
export type InsertQualityFeedback = typeof qualityFeedback.$inferInsert;

export type SocialPlatformConnection = typeof socialPlatformConnections.$inferSelect;
export type InsertSocialPlatformConnection = typeof socialPlatformConnections.$inferInsert;
export type OAuthState = typeof oauthStates.$inferSelect;
export type InsertOAuthState = typeof oauthStates.$inferInsert;
export type ResponseLearningPattern = typeof responseLearningPatterns.$inferSelect;
export type InsertResponseLearningPattern = typeof responseLearningPatterns.$inferInsert;

// Backoffice (migrations/20261117_04_backoffice_roles.sql): registo de ações de operadores.
export const adminAuditLog = pgTable("admin_audit_log", {
  id: serial("id").primaryKey(),
  actorUserId: integer("actor_user_id"),
  action: text("action").notNull(),
  targetUserId: integer("target_user_id"),
  details: jsonb("details"),
  ip: text("ip"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export type AdminAuditLogEntry = typeof adminAuditLog.$inferSelect;

// Transferência da função de super administrador (migrations/20261117_07_role_transfers.sql).
export const adminRoleTransfers = pgTable("admin_role_transfers", {
  id: serial("id").primaryKey(),
  fromUserId: integer("from_user_id").notNull(),
  toUserId: integer("to_user_id").notNull(),
  status: text("status").notNull().default("awaiting_from"),
  codeHash: text("code_hash"),
  attempts: integer("attempts").notNull().default(0),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  completedAt: timestamp("completed_at"),
});
export type AdminRoleTransfer = typeof adminRoleTransfers.$inferSelect;

// RJ-3.1: eventos do Stripe já recebidos (migrations/20261117_08_stripe_events.sql).
export const stripeEvents = pgTable("stripe_events", {
  id: text("id").primaryKey(),
  type: text("type").notNull(),
  status: text("status").notNull().default("processing"),
  attempts: integer("attempts").notNull().default(1),
  error: text("error"),
  receivedAt: timestamp("received_at").defaultNow().notNull(),
  processedAt: timestamp("processed_at"),
});

// --- RJ-5.6: reporte de erros ---
// RJ-13.3: chaves pessoais da extensão de Chrome (só a impressão SHA-256).
export const extensionKeys = pgTable("extension_keys", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  /** Membro da equipa que criou a chave (null = o dono): deixa de funcionar quando ele sai ou é suspenso. */
  memberId: integer("member_id").references(() => users.id, { onDelete: "cascade" }),
  keyHash: text("key_hash").notNull().unique(),
  label: text("label"),
  lastFour: text("last_four").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  /** Versão da extensão no último pedido (as anteriores à 0.2.2 não a enviam). */
  appVersion: text("app_version"),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
});

// Módulo Social: cada geração (textos ou imagem) fica registada. Conta para o limite mensal do
// plano e guarda o histórico de rascunhos (migrations/20261130_01_social_generations.sql).
// As imagens ficam em social_images (migrations/20261130_03_social_images.sql).
export const socialGenerations = pgTable("social_generations", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(), // "drafts" | "image"
  idea: text("idea"),
  tone: text("tone"),
  language: text("language"),
  result: jsonb("result"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// Módulo Social: perfil de redes sociais (migrations/20261130_02_social_profiles.sql).
// establishmentId null = perfil base da conta; com negócio = campos personalizados desse negócio.
export const socialProfiles = pgTable("social_profiles", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  establishmentId: integer("establishment_id").references(() => establishments.id, { onDelete: "cascade" }),
  fields: jsonb("fields").notNull().default({}),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// Calendário do Social (migrations/20261221_01_social_scheduled_posts.sql): publicações agendadas.
export const socialScheduledPosts = pgTable("social_scheduled_posts", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  establishmentId: integer("establishment_id").references(() => establishments.id, { onDelete: "set null" }),
  platform: text("platform").notNull(),
  text: text("text").notNull(),
  imageId: integer("image_id"), // social_images(id) ON DELETE SET NULL (na migração)
  scheduledFor: timestamp("scheduled_for", { withTimezone: true }).notNull(),
  status: text("status").notNull().default("agendado"),
  lang: text("lang").notNull().default("pt"),
  remindedAt: timestamp("reminded_at", { withTimezone: true }),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// Os textos e os dados do consumidor ficam cifrados (shared/encrypted-text.ts); o número fica em claro, para detetar repetidas.
// RJ-13.1 / RJ-13.2: reclamações recebidas por email reencaminhado (Livro de Reclamações, Portal da Queixa).
export const complaints = pgTable("complaints", {
  id: serial("id").primaryKey(),
  establishmentId: integer("establishment_id").notNull().references(() => establishments.id, { onDelete: "cascade" }),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  source: text("source").notNull(),
  inboundEmailId: text("inbound_email_id").unique(),
  fromEmail: encryptedText("from_email", "complaints.from_email"),
  subject: encryptedText("subject", "complaints.subject"),
  body: encryptedText("body", "complaints.body"),
  reference: text("reference"),
  receivedAt: timestamp("received_at", { withTimezone: true }).defaultNow().notNull(),
  dueAt: date("due_at", { mode: "date" }),
  status: text("status").notNull().default("nova"),
  responseText: encryptedText("response_text", "complaints.response_text"),
  respondedAt: timestamp("responded_at", { withTimezone: true }),
  // Maqueta de 08/12/2026 (migrations/20261208_01): tipo, origem, dados do consumidor e prova de resposta.
  kind: text("kind").notNull().default("reclamacao"),
  originVerified: boolean("origin_verified").notNull().default(false),
  consumerName: encryptedText("consumer_name", "complaints.consumer_name"),
  consumerEmail: encryptedText("consumer_email", "complaints.consumer_email"),
  consumerAddress: encryptedText("consumer_address", "complaints.consumer_address"),
  complaintDate: date("complaint_date", { mode: "date" }),
  extractedAt: timestamp("extracted_at", { withTimezone: true }),
  replyChannel: text("reply_channel"),
  replyTo: encryptedText("reply_to", "complaints.reply_to"),
  replySentAt: timestamp("reply_sent_at", { withTimezone: true }),
  replyEmailId: text("reply_email_id"),
  letterSentAt: timestamp("letter_sent_at", { withTimezone: true }),
  platformMarkedAt: timestamp("platform_marked_at", { withTimezone: true }),
  regulatorSentAt: timestamp("regulator_sent_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  establishmentIdx: index("complaints_establishment_idx").on(table.establishmentId, table.receivedAt),
}));

// O texto dos reportes fica cifrado; o email fica em claro (procura-se por ele ao apagar uma conta).
export const incidents = pgTable("incidents", {
  id: serial("id").primaryKey(),
  userId: integer("user_id"),
  reporterEmail: text("reporter_email").notNull(),
  source: text("source").notNull().default("app"),
  subject: encryptedText("subject", "incidents.subject"),
  description: encryptedText("description", "incidents.description").notNull(),
  pageUrl: text("page_url"),
  category: text("category").notNull().default("other"),
  severity: text("severity").notNull().default("medium"),
  aiSummary: encryptedText("ai_summary", "incidents.ai_summary"),
  aiReason: encryptedText("ai_reason", "incidents.ai_reason"),
  aiClassified: boolean("ai_classified").notNull().default(false),
  slaBusinessDays: integer("sla_business_days").notNull(),
  dueAt: timestamp("due_at", { withTimezone: true }).notNull(),
  status: text("status").notNull().default("open"),
  assignedTo: integer("assigned_to"),
  resolutionNote: text("resolution_note"),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  resolvedBy: integer("resolved_by"),
  inboundEmailId: text("inbound_email_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});
export type Incident = typeof incidents.$inferSelect;

export const incidentAttachments = pgTable("incident_attachments", {
  id: serial("id").primaryKey(),
  incidentId: integer("incident_id").notNull(),
  filename: encryptedText("filename", "incident_attachments.filename"),
  contentType: text("content_type").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  dataBase64: encryptedText("data_base64", "incident_attachments.data_base64").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const incidentEvents = pgTable("incident_events", {
  id: serial("id").primaryKey(),
  incidentId: integer("incident_id").notNull(),
  actorUserId: integer("actor_user_id"),
  type: text("type").notNull(),
  details: jsonb("details"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
