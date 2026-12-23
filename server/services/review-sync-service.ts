import { db } from "../db.js";
import { responses, reviews, socialPlatformConnections } from "../../shared/schema.js";
import { and, eq, sql } from "drizzle-orm";
import { locationOf } from "./google-locations.js";
import { GoogleReviewsService } from "./google-reviews-service.js";
import { planGoogleSync } from "./google-reviews-logic.js";

type PlatformName = "google" | "tripadvisor" | "booking" | "facebook";
/** `deadline`: hora a partir da qual não se começa mais nada. `recent`: lê só as avaliações mais recentes (hora a hora); a noite lê todas. */
type SyncOptions = { deadline?: number; recent?: boolean };

export const reviewSyncService = {
  /**
   * Começa pelas ligações há mais tempo sem sincronizar. `pending`: as que não couberam no prazo e ficam para a passagem
   * seguinte. `failed`: as que deram um erro inesperado (uma não pára as outras).
   */
  async syncAllConnectedPlatforms(opts: SyncOptions = {}): Promise<{ total: number; pending: number; failed: number }> {
    const rows = await db.select({ id: socialPlatformConnections.id }).from(socialPlatformConnections).where(eq(socialPlatformConnections.status, "connected"))
      .orderBy(sql`${socialPlatformConnections.lastSyncAt} ASC NULLS FIRST`);
    let total = 0, failed = 0;
    for (const [i, { id }] of rows.entries()) {
      if (opts.deadline && Date.now() > opts.deadline) return { total, pending: rows.length - i, failed };
      try {
        // Lida só na sua vez: entretanto a pessoa pode ter desligado, ou trocado o local do negócio.
        const now = await db.select().from(socialPlatformConnections).where(and(eq(socialPlatformConnections.id, id), eq(socialPlatformConnections.status, "connected")));
        total += (await this.syncConnections(now, opts)).total;
      } catch (err: any) {
        failed++;
        console.error(`[sync] connection ${id} failed:`, err?.message);
      }
    }
    return { total, pending: 0, failed };
  },

  // Sync only the connections owned by one user (used by the Inbox "Sincronizar" button).
  async syncForUser(userId: number): Promise<{ total: number }> {
    const rows = await db.select().from(socialPlatformConnections).where(and(
      eq(socialPlatformConnections.userId, userId),
      eq(socialPlatformConnections.status, "connected"),
    ));
    return this.syncConnections(rows);
  },

  async syncConnections(rows: any[], opts: SyncOptions = {}): Promise<{ total: number }> {
    const grouped: Record<PlatformName, typeof rows> = {
      google: [],
      tripadvisor: [],
      booking: [],
      facebook: [],
    };

    for (const row of rows) {
      // Ligações das contas-sandbox são fictícias: nunca chamar APIs reais.
      if ((row.meta as any)?.mode === "sandbox") continue;
      const platform = row.platform as PlatformName;
      if (grouped[platform]) grouped[platform].push(row);
    }

    const { imported: googleCount } = await this.syncGoogle(grouped.google, opts);
    await this.syncTripAdvisor(grouped.tripadvisor);
    await this.syncBooking(grouped.booking);
    const facebookCount = await this.syncFacebook(grouped.facebook, opts);
    return { total: googleCount + facebookCount };
  },

  /**
   * `failed`: ligações que o Google recusou (o motivo fica em meta.lastSync). `waiting`: a conta tem vários locais e
   * falta escolher o deste negócio.
   */
  async syncGoogle(connections: any[], opts: SyncOptions = {}): Promise<{ imported: number; failed: number; waiting: number }> {
    let imported = 0, failed = 0, waiting = 0;
    for (const connection of connections) {
      if (!connection.establishmentId) {
        // Without an establishment the reviews would never reach the inbox (RJ-1.1).
        console.warn(`[sync] connection ${connection.id} has no establishment_id; skipped`);
        continue;
      }
      if (connection.status === "pending_location") { waiting++; continue; }
      try {
        // Sem acesso válido não há nada a fazer; o erro fica registado em meta.lastSync.
        const accessToken = await GoogleReviewsService.getValidAccessToken(connection.id);
        const location = await locationOf(connection, accessToken);
        if (!location) { waiting++; continue; }
        const { items, cut } = await GoogleReviewsService.fetchReviews(location, accessToken, opts);
        const inserted = await this.saveGoogleReviews(connection.establishmentId, items.map((review) => ({ ...review, locationName: location.name })));
        // Leitura cortada pelo prazo: guarda o que leu e marca a ligação à mesma. Sem a marca, uma ligação enorme
        // voltava a ser a primeira todas as noites e mais ninguém sincronizava (revisão do #207).
        await this.markSynced(connection.id, { provider: "google", ok: true, imported: inserted, ...(cut ? { partial: true } : {}) });
        imported += inserted;
      } catch (error: any) {
        failed++;
        await this.markSynced(connection.id, { provider: "google", ok: false, error: error?.message || "sync_failed" });
      }
    }
    return { imported, failed, waiting };
  },

  /** Lê tudo o que já está guardado numa só consulta e grava só o que é novo ou mudou. Devolve quantas são novas. */
  async saveGoogleReviews(establishmentId: number, incoming: any[]): Promise<number> {
    const { rows } = await db.execute(sql`
      SELECT r.id, r.external_id AS "externalId", r.external_name AS "externalName", r.rating, r.review_text AS "reviewText",
             r.external_response_text AS "externalResponseText", x.ours
        FROM reviews r
        LEFT JOIN LATERAL (
          SELECT json_build_object('id', id, 'text', response_text, 'accepted', approved_at IS NOT NULL, 'published', coalesce(is_published, false),
                                   'recent', coalesce(published_at > now() - interval '1 hour', false)) AS ours
            FROM responses WHERE review_id = r.id ORDER BY created_at DESC, id DESC LIMIT 1) x ON true
       WHERE r.establishment_id = ${establishmentId} AND r.platform = 'google'`);
    const { inserts, updates, replies } = planGoogleSync(rows as any[], incoming);
    let inserted = 0;
    for (let i = 0; i < inserts.length; i += 200) {
      // A regra única (RJ-1.4) trava repetidas se duas sincronizações correrem ao mesmo tempo.
      const done = await db.insert(reviews).values(inserts.slice(i, i + 200).map((r) => ({ ...r, establishmentId })) as any)
        .onConflictDoNothing().returning({ id: reviews.id });
      inserted += done.length;
    }
    for (const { id, set } of updates) await db.update(reviews).set(set).where(eq(reviews.id, id));
    for (const { id, publishedAt } of replies) await db.update(responses).set({ isPublished: !!publishedAt, publishedAt }).where(eq(responses.id, id));
    return inserted;
  },

  async syncTripAdvisor(connections: any[]) {
    for (const connection of connections) {
      // Placeholder for API/scraping strategy.
      await this.markSynced(connection.id, { provider: "tripadvisor", ok: true, mode: "scraper_or_api" });
    }
  },

  async syncBooking(connections: any[]) {
    for (const connection of connections) {
      // Placeholder for API/scraping strategy.
      await this.markSynced(connection.id, { provider: "booking", ok: true, mode: "scraper_or_api" });
    }
  },

  // RJ-4.7: recomendações da página de Facebook (GET /{page-id}/ratings).
  // `recent` (hora a hora): só as 100 mais recentes. Os comentários pedem uma leitura por publicação: ficam para a noite.
  async syncFacebook(connections: any[], { recent }: SyncOptions = {}): Promise<number> {
    let total = 0;
    for (const connection of connections) {
      const meta = (connection.meta || {}) as any;
      if (!connection.establishmentId || !meta.pageId || !connection.accessToken) {
        console.warn(`[sync] facebook connection ${connection.id} incomplete; skipped`);
        continue;
      }
      let inserted = 0;
      try {
        const { decryptSensitiveData } = await import("../encryption.js");
        const { FacebookReviewsService } = await import("./facebook-reviews-service.js");
        const pageToken = await decryptSensitiveData(connection.accessToken);
        const items = await FacebookReviewsService.fetchReviews(meta.pageId, pageToken, recent ? 1 : undefined);
        for (const item of items) {
          const rows = await db.insert(reviews).values({
            establishmentId: connection.establishmentId,
            platform: "facebook",
            externalId: item.externalId,
            authorName: item.authorName,
            rating: item.rating,
            reviewText: item.reviewText,
            language: "pt",
            sentiment: item.sentiment,
            reviewDate: item.reviewDate,
          }).onConflictDoNothing().returning({ id: reviews.id });
          if (rows.length > 0) inserted++;
        }
        // RJ-16.2: comentários das publicações da página e do Instagram ligado. Cada fonte falha à
        // parte (ex.: ligação antiga sem as permissões do Instagram) sem estragar as recomendações.
        const comments: import("./facebook-logic.js").CommentReview[] = [];
        let commentErrors: string[] = [];
        for (const [name, fetcher] of recent ? [] : [
          ["facebook", () => FacebookReviewsService.fetchPageComments(meta.pageId, pageToken)],
          ["instagram", () => FacebookReviewsService.fetchInstagramComments(meta.pageId, pageToken)],
        ] as const) {
          try { comments.push(...(await fetcher())); } catch (e: any) { commentErrors.push(`${name}: ${e?.message || "falhou"}`); }
        }
        for (const c of comments) {
          const rows = await db.insert(reviews).values({
            establishmentId: connection.establishmentId,
            platform: c.platform,
            kind: c.kind,
            externalId: c.externalId,
            authorName: c.authorName,
            rating: null,
            reviewText: c.reviewText,
            language: "pt",
            sentiment: null,
            reviewDate: c.reviewDate,
            postContext: c.postContext,
          }).onConflictDoNothing().returning({ id: reviews.id });
          if (rows.length > 0) inserted++;
        }
        if (commentErrors.length) console.warn(`[sync] facebook ${connection.id} comentários:`, commentErrors.join("; "));
        await this.markSynced(connection.id, { provider: "facebook", ok: true, imported: inserted, ...(commentErrors.length ? { commentErrors } : {}) });
      } catch (error: any) {
        await this.markSynced(connection.id, { provider: "facebook", ok: false, error: error?.message || "sync_failed" });
      }
      total += inserted;
    }
    return total;
  },

  async markSynced(connectionId: number, meta: Record<string, any>) {
    await db.update(socialPlatformConnections)
      .set({
        lastSyncAt: new Date(),
        updatedAt: new Date(),
        // Junta o resultado em meta.lastSync em vez de apagar o resto do meta (dados do OAuth).
        meta: sql`coalesce(${socialPlatformConnections.meta}, '{}'::jsonb) || jsonb_build_object('lastSync', ${JSON.stringify({ ...meta, at: new Date().toISOString() })}::jsonb)`,
      })
      .where(eq(socialPlatformConnections.id, connectionId));
  },
};
