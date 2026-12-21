// RJ-4.7: ligação às recomendações (reviews) de uma página de Facebook pela Graph API.
// Ler: GET /{page-id}/ratings. Responder: comentário da página na história da recomendação.
// Até a Meta aprovar a app, só funciona para contas com papel na app (ver docs/FACEBOOK-SETUP.md).

import { facebookAppCredentials, mapFacebookRating, mapInstagramComments, mapPageComments, type CommentReview, type FacebookRating, type FbPost, type IgMedia } from "./facebook-logic.js";

const GRAPH_VERSION = process.env.FACEBOOK_GRAPH_VERSION || "v25.0";
const GRAPH = `https://graph.facebook.com/${GRAPH_VERSION}`;

async function graph<T = any>(path: string, params: Record<string, string>, method: "GET" | "POST" | "DELETE" = "GET"): Promise<T> {
  const url = new URL(path.startsWith("http") ? path : `${GRAPH}${path}`);
  let body: URLSearchParams | undefined;
  if (method === "GET" || method === "DELETE") {
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  } else {
    body = new URLSearchParams(params);
  }
  const res = await fetch(url.toString(), { method, body, signal: AbortSignal.timeout(15000) }); // RJ-8.3
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok || data?.error) {
    const err = data?.error || {};
    throw new Error(`Facebook ${res.status}: ${err.message || "erro desconhecido"} (code ${err.code ?? "?"})`);
  }
  return data as T;
}

export const FacebookReviewsService = {
  graphVersion: GRAPH_VERSION,

  buildOAuthUrl(state: string, redirectUri: string, scopes: string[]) {
    const { appId } = facebookAppCredentials(process.env);
    const params = new URLSearchParams({
      client_id: appId,
      redirect_uri: redirectUri,
      response_type: "code",
      state,
      scope: scopes.join(","),
    });
    return `https://www.facebook.com/${GRAPH_VERSION}/dialog/oauth?${params.toString()}`;
  },

  /** Código do login -> token de utilizador de longa duração (cerca de 60 dias). */
  async exchangeCode(code: string, redirectUri: string): Promise<{ userToken: string; expiresAt: Date | null }> {
    const { appId, appSecret } = facebookAppCredentials(process.env);
    const short = await graph<{ access_token: string }>("/oauth/access_token", {
      client_id: appId, client_secret: appSecret, redirect_uri: redirectUri, code,
    });
    const long = await graph<{ access_token: string; expires_in?: number }>("/oauth/access_token", {
      grant_type: "fb_exchange_token", client_id: appId, client_secret: appSecret, fb_exchange_token: short.access_token,
    });
    return {
      userToken: long.access_token,
      expiresAt: long.expires_in ? new Date(Date.now() + long.expires_in * 1000) : null,
    };
  },

  async me(userToken: string): Promise<{ id: string; name?: string }> {
    return graph("/me", { access_token: userToken, fields: "id,name" });
  },

  /** Páginas que a pessoa gere. O token de página obtido de um token longo não expira. */
  async listPages(userToken: string): Promise<Array<{ id: string; name: string; access_token: string }>> {
    const out: Array<{ id: string; name: string; access_token: string }> = [];
    let next: string | null = null;
    let first = true;
    while (first || next) {
      const data: any = first
        ? await graph("/me/accounts", { access_token: userToken, fields: "id,name,access_token", limit: "100" })
        : await graph(next as string, {});
      first = false;
      out.push(...(data.data || []));
      next = data.paging?.next || null;
    }
    return out;
  },

  /** Todas as recomendações da página (com paginação), já no formato das reviews da app. */
  async fetchReviews(pageId: string, pageToken: string, maxPages = 20) {
    const items: FacebookRating[] = [];
    let next: string | null = null;
    for (let i = 0; i < maxPages; i++) {
      const data: any = i === 0
        ? await graph(`/${pageId}/ratings`, {
            access_token: pageToken,
            fields: "created_time,recommendation_type,review_text,rating,has_rating,reviewer{id,name},open_graph_story{id}",
            limit: "100",
          })
        : await graph(next as string, {});
      items.push(...(data.data || []));
      next = data.paging?.next || null;
      if (!next) break;
    }
    return items.map(mapFacebookRating).filter((r): r is NonNullable<ReturnType<typeof mapFacebookRating>> => r !== null);
  },

  /** Publica a resposta como comentário da página. Devolve o id do comentário (para poder apagar). */
  async reply(storyId: string, pageToken: string, message: string): Promise<string> {
    const data = await graph<{ id: string }>(`/${storyId}/comments`, { access_token: pageToken, message }, "POST");
    return data.id;
  },

  /**
   * RJ-16.2: comentários das publicações recentes da página (últimos 30 dias, até 25 publicações),
   * ainda sem resposta da página.
   */
  async fetchPageComments(pageId: string, pageToken: string, now = new Date()) {
    const since = Math.floor((now.getTime() - 30 * 86_400_000) / 1000);
    const data: any = await graph(`/${pageId}/posts`, {
      access_token: pageToken, since: String(since), limit: "25",
      fields: "id,message,created_time,permalink_url,comments.limit(50){id,message,created_time,from{id,name},comments.limit(10){from{id}}}",
    });
    return ((data.data || []) as FbPost[]).flatMap((p) => mapPageComments(p, pageId));
  },

  /**
   * RJ-16.2: comentários da conta profissional do Instagram ligada à página (até 25 publicações
   * recentes com comentários). Sem conta ligada ou sem as permissões do Instagram, devolve [].
   */
  async fetchInstagramComments(pageId: string, pageToken: string) {
    const page: any = await graph(`/${pageId}`, { access_token: pageToken, fields: "instagram_business_account{id,username}" });
    const account = page.instagram_business_account;
    if (!account?.id) return [];
    const media: any = await graph(`/${account.id}/media`, { access_token: pageToken, fields: "id,caption,timestamp,permalink,comments_count", limit: "25" });
    const out: CommentReview[] = [];
    for (const m of (media.data || []) as IgMedia[]) {
      if (!m.comments_count) continue;
      const c: any = await graph(`/${m.id}/comments`, {
        access_token: pageToken, limit: "50",
        fields: "id,text,timestamp,username,from{id,username},replies{username,from{id}}",
      });
      out.push(...mapInstagramComments(m, c.data || [], { id: account.id, username: account.username || "" }));
    }
    return out;
  },

  /** RJ-16.2: responde a um comentário do Instagram como a conta. Devolve o id da resposta. */
  async replyInstagram(commentId: string, pageToken: string, message: string): Promise<string> {
    const data = await graph<{ id: string }>(`/${commentId}/replies`, { access_token: pageToken, message }, "POST");
    return data.id;
  },

  async deleteReply(commentId: string, pageToken: string): Promise<void> {
    await graph(`/${commentId}`, { access_token: pageToken }, "DELETE");
  },
};
