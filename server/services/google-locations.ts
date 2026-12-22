import { and, eq, ne, sql } from "drizzle-orm";
import { db } from "../db.js";
import { establishments, socialPlatformConnections as connections } from "../../shared/schema.js";
import { GoogleReviewsService } from "./google-reviews-service.js";
import { locationId, type GoogleLocation } from "./google-reviews-logic.js";

// Um local do Google por negócio (decisão de 22/12/2026). O local fica em meta.location. Se a conta tiver vários, a
// ligação espera em «pending_location», com a lista em meta.locations, até a pessoa escolher.
interface Business { userId: number; establishmentId: number }

/** Locais já ligados a outros negócios da mesma conta: código do local → nome do negócio. */
export async function locationsInUse({ userId, establishmentId }: Business, tx: Pick<typeof db, "select"> = db): Promise<Map<string, string>> {
  const rows = await tx.select({ meta: connections.meta, business: establishments.name }).from(connections)
    .innerJoin(establishments, eq(establishments.id, connections.establishmentId))
    .where(and(
      eq(connections.userId, userId),
      eq(connections.platform, "google"),
      ne(connections.establishmentId, establishmentId),
      ne(connections.status, "disconnected"),
    ));
  return new Map(rows.map((r) => [locationId((r.meta as any)?.location?.name), r.business] as const).filter(([id]) => id));
}

/** `usedBy`: outro negócio da conta já tem este local. `gone`: a ligação foi desligada entretanto. Nos dois casos não muda nada. */
export type ConnectLocationResult = { connected: boolean; usedBy?: string; gone?: true };

export async function connectLocation(connectionId: number, business: Business, location: GoogleLocation): Promise<ConnectLocationResult> {
  return db.transaction(async (tx) => {
    // Uma escolha de cada vez por conta: dois negócios podem pedir o mesmo local ao mesmo tempo.
    await tx.execute(sql`SELECT id FROM users WHERE id = ${business.userId} FOR UPDATE`);
    const usedBy = (await locationsInUse(business, tx)).get(locationId(location.name));
    if (usedBy) return { connected: false, usedBy };
    const updated = await tx.update(connections).set({
      status: "connected",
      meta: sql`(coalesce(${connections.meta}, '{}'::jsonb) - 'locations') || ${JSON.stringify({ location })}::jsonb`,
      updatedAt: new Date(),
      // Sem esta condição, desligar a meio de uma sincronização voltava a dar a ligação como ligada, já sem chaves.
    }).where(and(eq(connections.id, connectionId), ne(connections.status, "disconnected"))).returning({ id: connections.id });
    return updated.length ? { connected: true } : { connected: false, gone: true };
  });
}

/**
 * O local de uma ligação. As feitas antes de 22/12/2026 não o têm guardado: se a conta só tiver um, ficam com ele;
 * se tiver vários, passam a esperar pela escolha (null) em vez de os misturar.
 */
export async function locationOf(connection: { id: number; userId: number | null; establishmentId: number; meta: any }, accessToken: string): Promise<GoogleLocation | null> {
  if (connection.meta?.location?.name) return connection.meta.location;
  const { locations, partial } = await GoogleReviewsService.listLocations(accessToken);
  if (locations.length === 0) throw new Error("Esta conta do Google não gere nenhum local.");
  const business = { userId: connection.userId ?? 0, establishmentId: connection.establishmentId };
  if (locations.length === 1 && !partial) {
    const { connected, gone } = await connectLocation(connection.id, business, locations[0]);
    if (connected) return locations[0];
    if (gone) return null;
  }
  await db.update(connections).set({
    status: "pending_location",
    meta: sql`coalesce(${connections.meta}, '{}'::jsonb) || ${JSON.stringify({ locations })}::jsonb`,
    updatedAt: new Date(),
  }).where(and(eq(connections.id, connection.id), ne(connections.status, "disconnected")));
  return null;
}
