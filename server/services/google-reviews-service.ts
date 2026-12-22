
import { and, eq, ne } from "drizzle-orm";
import { db } from "../db.js";
import { socialPlatformConnections } from "../../shared/schema.js";
import { decryptSensitiveData, encryptSensitiveData } from "../encryption.js";
import { isGoogleReviewName, toGoogleLocations, type GoogleLocation, type GoogleReview, type RawGoogleLocation } from "./google-reviews-logic.js";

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
          .where(and(eq(socialPlatformConnections.id, connectionId), ne(socialPlatformConnections.status, "disconnected")));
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
      // Se a pessoa desligou entretanto, a chave nova não se guarda: desligar apaga-as.
      .where(and(eq(socialPlatformConnections.id, connectionId), ne(socialPlatformConnections.status, "disconnected")));

    console.log(`[F8] Connection ${connectionId} refreshed, expires at ${newExpiresAt.toISOString()}`);
    return newAccessToken;
  }

  /**
   * Avaliações de um local, 50 por página, as mais recentes primeiro. Depois de `deadline` não pede mais páginas e
   * devolve o que já leu (`cut`). A primeira lê-se sempre: renovar o acesso também gasta tempo, e uma ligação sem nada
   * lido contava como sincronizada. `recent`: só a primeira página, para as passagens de hora a hora.
   */
  static async fetchReviews(location: GoogleLocation, accessToken: string, { deadline, recent }: { deadline?: number; recent?: boolean } = {}) {
    return this.fetchAllPages<GoogleReview>(
      `https://mybusiness.googleapis.com/v4/${location.name}/reviews?pageSize=50&orderBy=updateTime%20desc`,
      "reviews", accessToken, `reviews of ${location.name}`, recent ? 1 : 20, deadline,
    );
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
    if (maxPages > 1) console.warn(`[google] ${label}: stopped after ${maxPages} pages`);
    return { items, cut: false };
  }

  /**
   * Locais que a pessoa gere no Perfil da Empresa.
   * RJ-4.1: a Business Information API devolve "locations/{id}", mas a API de reviews (v4)
   * precisa de "accounts/{a}/locations/{l}"; o readMask é obrigatório.
   * `partial`: um grupo de locais não respondeu e podem faltar locais.
   */
  static async listLocations(accessToken: string): Promise<{ locations: GoogleLocation[]; partial: boolean }> {
    const { items: accounts } = await this.fetchAllPages<{ name: string }>(
      `${this.accountManagementUrl}/accounts?pageSize=20`, "accounts", accessToken, "accounts", 10,
    );
    const raw: RawGoogleLocation[] = [];
    let refused: unknown;
    for (const account of accounts) {
      try {
        const { items } = await this.fetchAllPages<Omit<RawGoogleLocation, "account">>(
          `${this.businessInfoUrl}/${account.name}/locations?readMask=name,title,storefrontAddress&pageSize=100`,
          "locations", accessToken, `locations of ${account.name}`, 10,
        );
        raw.push(...items.map((l) => ({ ...l, account: account.name })));
      } catch (error: any) {
        // Um grupo de locais sem acesso não esconde os outros.
        console.warn("[google]", error?.message);
        refused = error;
      }
    }
    if (raw.length === 0 && refused) throw refused;
    return { locations: toGoogleLocations(raw), partial: !!refused };
  }
}
