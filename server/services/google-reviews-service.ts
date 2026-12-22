
import { and, eq } from "drizzle-orm";
import { db } from "../db.js";
import { socialPlatformConnections } from "../../shared/schema.js";
import { decryptSensitiveData, encryptSensitiveData } from "../encryption.js";
import { isGoogleReviewName, type GoogleReview } from "./google-reviews-logic.js";

// RJ-8.3: cada chamada à Google tem no máximo 15 s (a função da Vercel tem 30 s no total).
const EXTERNAL_TIMEOUT_MS = 15000;

// Serviço dedicado à gestão de reviews do Google Business Profile
export class GoogleReviewsService {
  private static accountManagementUrl = "https://mybusinessaccountmanagement.googleapis.com/v1";
  private static businessInfoUrl = "https://mybusinessbusinessinformation.googleapis.com/v1";

  /**
   * Returns a valid Google access token for the given connection.
   * If the stored access token is expired (or near expiry), refreshes
   * it via the OAuth refresh_token grant. On invalid_grant (refresh
   * token revoked or expired), marks the connection as 'expired' and
   * throws.
   */
  static async getValidAccessToken(connectionId: number): Promise<string> {
    const [conn] = await db
      .select()
      .from(socialPlatformConnections)
      .where(eq(socialPlatformConnections.id, connectionId))
      .limit(1);

    if (!conn) {
      throw new Error(`Connection ${connectionId} not found`);
    }
    if (conn.status === "expired") {
      throw new Error(`Connection ${connectionId} is expired — user must reconnect`);
    }
    if (!conn.accessToken || !conn.refreshToken) {
      throw new Error(`Connection ${connectionId} missing tokens`);
    }

    const now = Date.now();
    const expiresAtMs = conn.tokenExpiresAt ? new Date(conn.tokenExpiresAt).getTime() : 0;
    const SAFETY_MARGIN_MS = 60_000;

    if (expiresAtMs > now + SAFETY_MARGIN_MS) {
      return await decryptSensitiveData(conn.accessToken);
    }

    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    if (!clientId || !clientSecret) {
      throw new Error("Google OAuth credentials missing in env");
    }

    const refreshTokenPlain = await decryptSensitiveData(conn.refreshToken);
    if (!refreshTokenPlain) {
      throw new Error(`Connection ${connectionId} refresh_token failed to decrypt`);
    }

    const refreshRes = await fetch("https://oauth2.googleapis.com/token", {
      signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS),
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: "refresh_token",
        refresh_token: refreshTokenPlain,
      }),
    });

    if (!refreshRes.ok) {
      let errorBody: any = {};
      try {
        errorBody = await refreshRes.json();
      } catch {
        // ignore parse error
      }
      const errorCode = errorBody?.error;

      if (errorCode === "invalid_grant") {
        console.error(
          `[F8] Connection ${connectionId} got invalid_grant from Google — marking as expired`
        );
        await db
          .update(socialPlatformConnections)
          .set({ status: "expired", updatedAt: new Date() })
          .where(eq(socialPlatformConnections.id, connectionId));
        throw new Error(
          `Connection ${connectionId} refresh_token expired or revoked — user must reconnect`
        );
      }

      throw new Error(
        `Google token refresh failed (${refreshRes.status}): ${JSON.stringify(errorBody)}`
      );
    }

    const refreshData = (await refreshRes.json()) as {
      access_token?: string;
      expires_in?: number;
    };
    const newAccessToken = refreshData.access_token;
    const newExpiresIn = refreshData.expires_in;
    if (!newAccessToken || !newExpiresIn) {
      throw new Error(`Google token refresh response missing access_token or expires_in`);
    }

    const newExpiresAt = new Date(Date.now() + newExpiresIn * 1000);
    const newAccessEncrypted = await encryptSensitiveData(newAccessToken);

    await db
      .update(socialPlatformConnections)
      .set({
        accessToken: newAccessEncrypted,
        tokenExpiresAt: newExpiresAt,
        updatedAt: new Date(),
      })
      .where(eq(socialPlatformConnections.id, connectionId));

    console.log(`[F8] Connection ${connectionId} refreshed, expires at ${newExpiresAt.toISOString()}`);
    return newAccessToken;
  }

  /**
   * Obtém reviews de uma ligação Google concreta (pelo id da linha em social_platform_connections).
   * Depois de `deadline` não pede mais páginas e devolve o que já leu (as mais recentes vêm primeiro). A primeira
   * página lê-se sempre: renovar o acesso e listar os locais também gasta tempo, e uma ligação sem nada lido contava
   * como sincronizada. `next`: ficou leitura por fazer, e é por este local que se começa na vez seguinte (`startAt`);
   * sem isto, numa conta com muitos locais os últimos nunca eram lidos.
   */
  static async fetchReviewsForConnection(connectionId: number, opts: { deadline?: number; startAt?: string } = {}): Promise<{ reviews: any[]; next?: string }> {
    // Sem token válido não há nada a fazer; o erro sobe para a sincronização o registar (meta.lastSync).
    const accessToken = await this.getValidAccessToken(connectionId);

    const all = await this.fetchLocations(accessToken);
    const start = Math.max(0, all.findIndex((l) => l.reviewsParent === opts.startAt));
    const locations = [...all.slice(start), ...all.slice(0, start)];
    const found: any[] = [];
    for (const [i, { reviewsParent, title }] of locations.entries()) {
      if (i > 0 && opts.deadline && Date.now() > opts.deadline) return { reviews: found, next: reviewsParent };
      const { items, cut } = await this.fetchReviewsByLocation(reviewsParent, accessToken, opts.deadline);
      found.push(...items.map((review: any) => ({ ...review, locationName: reviewsParent, locationTitle: title })));
      // Cortado a meio: recomeça-se por ele. Se já era o primeiro, nem sozinho cabe: passa a vez ao seguinte.
      if (cut) return { reviews: found, next: locations[i === 0 ? 1 % locations.length : i].reviewsParent };
    }
    return { reviews: found };
  }

  /**
   * Pedido à API sobre uma avaliação, com o token do negócio. `reviewName` é o nome completo
   * (accounts/…/locations/…/reviews/…): com o código curto a API devolve sempre 404 (22/12/2026: era por isso
   * que publicar nunca funcionava, e retirar dizia «retirada» sem retirar nada).
   */
  private static async reviewRequest(method: "GET" | "PUT" | "DELETE", userExternalId: string, establishmentId: number | null, reviewName: string, comment?: string): Promise<Response> {
    if (!isGoogleReviewName(reviewName)) throw new Error(`Nome de avaliação incompleto: ${String(reviewName).slice(0, 40)}`);
    const [connection] = await db.select().from(socialPlatformConnections).where(and(
      eq(socialPlatformConnections.userExternalId, userExternalId),
      eq(socialPlatformConnections.platform, "google"),
      eq(socialPlatformConnections.establishmentId, establishmentId),
      eq(socialPlatformConnections.status, "connected"),
    ));
    if (!connection) throw new Error("Conta Google não encontrada.");
    const accessToken = await this.getValidAccessToken(connection.id);
    return fetch(`https://mybusiness.googleapis.com/v4/${reviewName}${method === "GET" ? "" : "/reply"}`, {
      signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS),
      method,
      headers: { Authorization: `Bearer ${accessToken}`, ...(comment === undefined ? {} : { "Content-Type": "application/json" }) },
      body: comment === undefined ? undefined : JSON.stringify({ comment }),
    });
  }

  /** A avaliação como está agora no Google; null se já não existe (o cliente pode apagá-la). */
  static async fetchReview(userExternalId: string, reviewName: string, establishmentId: number | null): Promise<GoogleReview | null> {
    const response = await this.reviewRequest("GET", userExternalId, establishmentId, reviewName);
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`Google review failed (${response.status}): ${(await response.text()).slice(0, 300)}`);
    return (await response.json()) as GoogleReview;
  }

  /** Publica a resposta. A API substitui a que lá estiver: ver primeiro com fetchReview se já há uma. */
  static async replyToReview(userExternalId: string, reviewName: string, replyText: string, establishmentId: number | null) {
    const response = await this.reviewRequest("PUT", userExternalId, establishmentId, reviewName, replyText);
    if (!response.ok) throw new Error(`Google reply failed (${response.status}): ${(await response.text()).slice(0, 300)}`);
    return response.json();
  }

  /** Retira a resposta. 404: já não está lá (apagada no Google). */
  static async deleteReply(userExternalId: string, reviewName: string, establishmentId: number | null): Promise<void> {
    const response = await this.reviewRequest("DELETE", userExternalId, establishmentId, reviewName);
    if (response.ok || response.status === 404) return;
    throw new Error(`Google delete reply failed (${response.status}): ${(await response.text()).slice(0, 300)}`);
  }

  /** GET paginado: segue nextPageToken até ao fim (ou até maxPages, por segurança). `cut`: parou por causa do prazo. */
  private static async fetchAllPages<T>(
    baseUrl: string,
    itemsKey: string,
    accessToken: string,
    label: string,
    maxPages = 20,
    deadline?: number,
  ): Promise<{ items: T[]; cut: boolean }> {
    const items: T[] = [];
    let pageToken = "";
    for (let page = 0; page < maxPages; page++) {
      if (page > 0 && deadline && Date.now() > deadline) return { items, cut: true };
      const url = new URL(baseUrl);
      if (pageToken) url.searchParams.set("pageToken", pageToken);
      const response = await fetch(url.toString(), { headers: { Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS) });
      if (!response.ok) {
        const body = (await response.text()).slice(0, 300);
        // RJ-4.1: antes os erros eram engolidos e a sincronização dizia "OK, 0 reviews".
        throw new Error(`Google ${label} ${response.status}: ${body}`);
      }
      const payload = (await response.json()) as Record<string, any>;
      items.push(...((payload[itemsKey] as T[]) || []));
      pageToken = payload.nextPageToken || "";
      if (!pageToken) return { items, cut: false };
    }
    console.warn(`[google] ${label}: stopped after ${maxPages} pages`);
    return { items, cut: false };
  }

  /**
   * Contas e locais do utilizador.
   * RJ-4.1: a Business Information API devolve "locations/{id}", mas a API de reviews (v4)
   * precisa de "accounts/{a}/locations/{l}". Antes juntava-se só "locations/{id}/reviews",
   * que nunca devolvia nada; e faltava o readMask, obrigatório na listagem de locais.
   */
  private static async fetchLocations(accessToken: string) {
    const { items: accounts } = await this.fetchAllPages<{ name: string }>(
      `${this.accountManagementUrl}/accounts?pageSize=20`, "accounts", accessToken, "accounts", 10,
    );
    const locations: Array<{ name: string; title: string; reviewsParent: string }> = [];
    for (const account of accounts) {
      const { items: accountLocations } = await this.fetchAllPages<{ name: string; title?: string }>(
        `${this.businessInfoUrl}/${account.name}/locations?readMask=name,title&pageSize=100`,
        "locations", accessToken, `locations of ${account.name}`, 10,
      );
      for (const loc of accountLocations) {
        const reviewsParent = loc.name.startsWith("accounts/") ? loc.name : `${account.name}/${loc.name}`;
        locations.push({ name: loc.name, title: loc.title || "", reviewsParent });
      }
    }
    return locations;
  }

  /** Todas as reviews de um local (50 por página, mais recentes primeiro). */
  private static async fetchReviewsByLocation(reviewsParent: string, accessToken: string, deadline?: number) {
    return this.fetchAllPages<any>(
      `https://mybusiness.googleapis.com/v4/${reviewsParent}/reviews?pageSize=50&orderBy=updateTime%20desc`,
      "reviews", accessToken, `reviews of ${reviewsParent}`, 20, deadline,
    );
  }
}
