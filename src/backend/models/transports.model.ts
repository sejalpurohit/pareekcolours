import "server-only";
import type { Ctx } from "@backend/http/context";
import type { Database, TransportRow } from "@backend/db/database.types";
import { readAllPages } from "@backend/db/pagination";
import type { TransportListQuery } from "@shared/schemas/transport";

export async function transportRows(ctx: Ctx, filters: TransportListQuery): Promise<TransportRow[]> {
  return readAllPages((start, end) => {
    let query = ctx.db.from("transports").select("*").is("deleted_at", null).order("name").order("id");
    if (filters.status !== "all") query = query.eq("is_active", filters.status === "active");
    return query.range(start, end);
  });
}

export function insertTransportRow(db: Ctx['db'], values: Database['public']['Tables']['transports']['Insert']) {
  return db.from('transports').insert(values).select('*').single();
}

export function updateTransportRow(db: Ctx['db'], id: string, patch: Partial<TransportRow>) {
  return db.from('transports').update(patch).eq('id', id).is('deleted_at', null).select('*').maybeSingle();
}

export function softDeleteTransportRow(db: Ctx['db'], id: string, deletedAt: string) {
  return db.from('transports').update({ deleted_at: deletedAt }).eq('id', id).is('deleted_at', null).select('id').maybeSingle();
}

export function transportOptions(db: Ctx['db']) {
  return db.rpc('order_transport_options');
}
