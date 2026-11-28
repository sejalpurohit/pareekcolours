import "server-only";
import type { Ctx } from "@backend/http/context";
import { requireActive, requireAdmin } from "@backend/auth/session";
import { badRequest, dbError, notFound } from "@backend/http/errors";
import type { CatalogLists, CatalogItem } from "@shared/api-types";
import { catalogItemSchema, productVariantsSchema, updateCatalogItemSchema } from "@shared/schemas/catalog";
import { catalogRows, maxSortOrder, saveCatalogProduct, savedCatalogRow, liveCatalogRow, insertCatalogRow, softDeleteCatalogRow } from "@backend/models/catalog.model";
import type { CatalogRow, Json } from "@backend/db/database.types";
import { getOrderingCatalog } from "@shared/product-options";
const view = (r: CatalogRow): CatalogItem => ({ id: r.id, name: r.name, deletedAt: r.deleted_at, type: r.type, sortOrder: r.sort_order, createdAt: r.created_at,
  ...(r.type === "product" ? { variants: r.variants == null ? null : productVariantsSchema.parse(r.variants) } : {}),
});
function productSaveError(error: { code?: string; message: string }): never {
  if (error.message.includes("product_options_too_many_choices")) throw badRequest("Use at most 500 shades and 500 pack sizes for the product.");
  if (error.message.includes("master_item_unavailable")) throw badRequest("A selected shade, pack size or quality is no longer available. Refresh the master lists and choose again.");
  return dbError(error);
}
export async function listCatalog(ctx: Ctx, opts: { includeDeleted: boolean } = { includeDeleted: false }): Promise<CatalogLists> {
  await requireActive(ctx);
  const rows = await catalogRows(ctx, ctx.user.role === "admin" && opts.includeDeleted);
  const catalog = { products: rows.filter(r => r.type === "product").map(view), shades: rows.filter(r => r.type === "shade").map(view), packSizes: rows.filter(r => r.type === "pack_size").map(view), qualities: rows.filter(r => r.type === "quality").map(view) };
  return ctx.user.role === "admin" ? catalog : getOrderingCatalog(catalog);
}
export async function addCatalogItem(ctx: Ctx, input: unknown): Promise<CatalogItem> {
  await requireAdmin(ctx); const parsed = catalogItemSchema.parse(input);
  if (parsed.type === "product" && parsed.variants != null) {
    const { data: id, error } = await saveCatalogProduct(ctx.db, { p_product_id: null, p_name: parsed.name, p_variants: parsed.variants as unknown as Json });
    if (error) productSaveError(error);
    const { data, error: readError } = await savedCatalogRow(ctx.db, id!);
    if (readError) dbError(readError);
    return view(data!);
  }
  const { data, error } = await insertCatalogRow(ctx.db, { type: parsed.type, name: parsed.name, sort_order: parsed.type === "pack_size" ? await maxSortOrder(ctx, parsed.type) + 1 : 0 });
  if (error) dbError(error);
  return view(data!);
}
export async function updateCatalogItem(ctx: Ctx, id: string, input: unknown): Promise<CatalogItem> {
  await requireAdmin(ctx);
  const parsed = updateCatalogItemSchema.parse(input);
  const { data: existing, error: lookupError } = await liveCatalogRow(ctx.db, id);
  if (lookupError) dbError(lookupError);
  if (!existing) throw notFound("Product not found");
  if (existing.type !== "product") throw badRequest("Only products have configurable options.");
  const { error } = await saveCatalogProduct(ctx.db, {
    p_product_id: id,
    p_name: parsed.name ?? existing.name,
    p_variants: (parsed.variants === undefined ? existing.variants : parsed.variants) as unknown as Json | null,
  });
  if (error) productSaveError(error);
  const { data, error: readError } = await savedCatalogRow(ctx.db, id);
  if (readError) dbError(readError);
  return view(data!);
}
export async function deleteCatalogItem(ctx: Ctx, id: string): Promise<void> {
  await requireAdmin(ctx);
  const { data, error } = await softDeleteCatalogRow(ctx.db, id, new Date().toISOString());
  if (error) dbError(error); if (!data) throw notFound("Item not found");
}
