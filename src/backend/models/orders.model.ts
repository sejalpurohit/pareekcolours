import "server-only";
import type { OrderStatus } from "@shared/types";
import type { Database } from "@backend/db/database.types";
import type { Ctx } from "@backend/http/context";
import type { OrderListQuery } from "@shared/schemas/order";
import { dbError } from "@backend/http/errors";
import { readAllPages } from "@backend/db/pagination";
type OrderFilters = Pick<OrderListQuery, "status" | "placedBy" | "search" | "product" | "quality" | "noQuality">;
export async function filteredOrderQuery(ctx: Ctx, q: OrderFilters) {
  // An inner embed filters parent orders before count/pagination, without duplicating
  // orders that contain several matching lines. Product names are immutable snapshots.
  let query = q.product
    ? ctx.db.from("orders").select("*, order_items!inner(product)", { count: "exact" })
    : ctx.db.from("orders").select("*", { count: "exact" });
  query = query.order("created_at", { ascending: false }).order("order_id");
  if (q.product) query = query.eq("order_items.product", q.product);
  // Apply both predicates to the same embedded item, never different lines.
  if (q.quality) query = query.eq("order_items.quality", q.quality);
  else if (q.noQuality) query = query.is("order_items.quality", null);
  if (ctx.user.role !== "admin") query = query.eq("placed_by", ctx.user.id);
  else if (q.placedBy) query = query.eq("placed_by", q.placedBy);
  if (q.status) query = query.eq("status", q.status);
  if (q.search) {
    // Query grammar cannot be supplied through search text.
    const term = q.search.replace(/[^A-Za-z0-9-]/g, "").trim();
    if (term || ctx.user.role === "admin") {
      const clauses = term ? [`order_id.ilike.${term}%`] : [];
      if (ctx.user.role === "admin") {
        const namePattern = q.search.replace(/[\\%_]/g, "\\$&");
        const { data, error } = await ctx.db.from("users").select("id").ilike("full_name", `%${namePattern}%`);
        if (error) dbError(error);
        if (data?.length) clauses.push(`placed_by.in.(${data.map(u => u.id).join(",")})`);
      }
      query = clauses.length ? query.or(clauses.join(",")) : query.eq("order_id", "__no_matching_order__");
    } else query = query.eq("order_id", "__no_matching_order__");
  }
  // A wrapper keeps async from executing Supabase's thenable query builder here.
  return { query };
}
export async function orderRows(ctx: Ctx, q: OrderListQuery) {
  const { query } = await filteredOrderQuery(ctx, q);
  const { data, count, error } = await query.range((q.page - 1) * q.pageSize, q.page * q.pageSize - 1);
  if (error) dbError(error);
  return { rows: data ?? [], total: count ?? 0 };
}
export async function itemRows(ctx: Ctx, ids: string[]) {
  if (!ids.length) return [];
  // At most 200 order lines each. Page through rows rather than silently truncating at the API default.
  return readAllPages((start, end) => ctx.db.from("order_items").select("*").in("order_id", ids).order("position").order("id").range(start, end));
}

export function orderPeopleRows(db: Ctx['db'], ids: string[]) {
  return db.from('users').select('id,full_name,role,details,deleted_at').in('id', [...new Set(ids)]);
}

export function createOrderRecord(db: Ctx['db'], args: Database['public']['Functions']['create_order']['Args']) {
  return db.rpc('create_order', args);
}

export function createdOrderRow(db: Ctx['db'], id: string) {
  return db.from('orders').select('created_at').eq('order_id', id).single();
}

export function orderProductNames(db: Ctx['db']) {
  return db.rpc('order_product_names');
}

export function orderProductQualities(db: Ctx['db'], product: string) {
  return db.rpc('order_product_qualities', { p_product: product });
}

export function orderRow(db: Ctx['db'], id: string) {
  return db.from('orders').select('*').eq('order_id', id).maybeSingle();
}

export function orderStatusCounts(db: Ctx['db']) {
  return db.rpc('order_status_counts');
}

export function orderCountBetween(db: Ctx['db'], start: string, end: string) {
  return db.from('orders').select('order_id', { count: 'exact', head: true }).gte('created_at', start).lt('created_at', end);
}

export function updateOrderStatus(db: Ctx['db'], id: string, status: OrderStatus, changedAt: string, changedBy: string) {
  return db.from('orders').update({ status, status_changed_at: changedAt, status_changed_by: changedBy }).eq('order_id', id).select('order_id').maybeSingle();
}
