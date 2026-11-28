import "server-only";
import type { Database } from "@backend/db/database.types";
import type { Ctx } from "@backend/http/context";
import { dbError } from "@backend/http/errors";
import type { CatalogType } from "@shared/types";
export async function catalogRows(ctx: Ctx, includeDeleted = false) {
  let query = ctx.db.from("catalog").select("*").order("sort_order").order("name");
  if (!includeDeleted) query = query.is("deleted_at", null);
  const { data, error } = await query;
  if (error) dbError(error);
  return data ?? [];
}
export async function maxSortOrder(ctx: Ctx, type: CatalogType) {
  const { data, error } = await ctx.db.from("catalog").select("sort_order").eq("type", type).order("sort_order", { ascending: false }).limit(1);
  if (error) dbError(error);
  return data?.[0]?.sort_order ?? -1;
}

export function saveCatalogProduct(db: Ctx['db'], args: Database['public']['Functions']['save_catalog_product']['Args']) {
  return db.rpc('save_catalog_product', args);
}

export function savedCatalogRow(db: Ctx['db'], id: string) {
  return db.from('catalog').select('*').eq('id', id).single();
}

export function liveCatalogRow(db: Ctx['db'], id: string) {
  return db.from('catalog').select('*').eq('id', id).is('deleted_at', null).maybeSingle();
}

export function insertCatalogRow(db: Ctx['db'], values: Database['public']['Tables']['catalog']['Insert']) {
  return db.from('catalog').insert(values).select('*').single();
}

export function softDeleteCatalogRow(db: Ctx['db'], id: string, deletedAt: string) {
  return db.from('catalog').update({ deleted_at: deletedAt }).eq('id', id).is('deleted_at', null).select('id').maybeSingle();
}
