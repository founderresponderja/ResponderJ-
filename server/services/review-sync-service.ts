import { db } from "../db.js";
import { reviews, socialPlatformConnections } from "../../shared/schema.js";
import { and, eq, sql } from "drizzle-orm";
import { GoogleReviewsService } from "./google-reviews-service.js";
import { sentimentFromRating } from "../../shared/sentiment.js";

type PlatformName = "google" | "tripadvisor" | "booking" | "facebook";

export const reviewSyncService = {
  /**
   * Começa pelas ligações há mais tempo sem sincronizar. `pending`: as que não couberam no prazo e ficam para a noite
   * seguinte. `failed`: as que deram um erro inesperado (uma não pára as outras).
   */
  async syncAllConnectedPlatforms(opts: { deadline?: number } = {}): Promise<{ total: number; pending: number; failed: number }> {
    const rows = await db.select().from(socialPlatformConnections).where(eq(socialPlatformConnections.status, "connected"))
      .orderBy(sql`${socialPlatformConnections.lastSyncAt} ASC NULLS FIRST`);
    let total = 0, failed = 0;
    for (const [i, row] of rows.entries()) {
      if (opts.deadline && Date.now() > opts.deadline) return { total, pending: rows.length - i, failed };
      try {
        total += (await this.syncConnections([row], opts)).total;
      } catch (err: any) {
        failed++;
        console.error(`[sync] connection ${row.id} failed:`, err?.message);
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

  async syncConnections(rows: any[], opts: { deadline?: number } = {}): Promise<{ total: number }> {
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

    const googleCount = await this.syncGoogle(grouped.google);
    await this.syncTripAdvisor(grouped.tripadvisor);
    await this.syncBooking(grouped.booking);
    const facebookCount = await this.syncFacebook(grouped.facebook);
    return { total: googleCount + facebookCount };
  },

  async syncGoogle(connections: any[]): Promise<number> {
    let totalInserted = 0;
    for (const connection of connections) {
      let inserted = 0;
      if (!connection.establishmentId) {
        // Without an establishment the reviews would never reach the inbox (RJ-1.1).
        console.warn(`[sync] connection ${connection.id} has no establishment_id; skipped`);
        continue;
      }
      try {
        const googleReviews = await GoogleReviewsService.fetchReviewsForConnection(connection.id);
        for (const review of googleReviews) {
          const reviewExternalId = String(review.reviewId || review.name || "");
          if (!reviewExternalId) continue;

          const [existing] = await db.select().from(reviews).where(and(
            eq(reviews.platform, "google"),
            eq(reviews.externalId, reviewExternalId),
            eq(reviews.establishmentId, connection.establishmentId),
          ));
          if (existing) continue;

          // A regra única (RJ-1.4) trava repetidas se duas sincronizações correrem ao mesmo tempo.
          const insertedRows = await db.insert(reviews).values({
            establishmentId: connection.establishmentId,
            platform: "google",
            externalId: reviewExternalId,
            authorName: review.reviewer?.displayName || "Cliente Google",
            rating: GoogleReviewsService.starRatingToNumber(review.starRating),
            reviewText: review.comment || "",
            language: "pt",
            // RJ-4.3: sentimento de base pelas estrelas, sem chamar a IA; a geração de resposta substitui-o.
            sentiment: sentimentFromRating(GoogleReviewsService.starRatingToNumber(review.starRating)),
            reviewDate: review.createTime ? new Date(review.createTime) : new Date(),
          }).onConflictDoNothing().returning({ id: reviews.id });
          if (insertedRows.length > 0) inserted++;
        }

        await this.markSynced(connection.id, {
          provider: "google",
          ok: true,
          imported: inserted,
        });
      } catch (error: any) {
        await this.markSynced(connection.id, {
          provider: "google",
          ok: false,
          error: error?.message || "sync_failed",
        });
      }
      totalInserted += inserted;
    }
    return totalInserted;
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
  async syncFacebook(connections: any[]): Promise<number> {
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
        const items = await FacebookReviewsService.fetchReviews(meta.pageId, pageToken);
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
        for (const [name, fetcher] of [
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
