import "server-only";
import type { Ctx } from "@backend/http/context";
import { dbError, forbidden, notFound } from "@backend/http/errors";
import type { Database, UserRow } from "@backend/db/database.types";
import { readAllPages } from "@backend/db/pagination";
export async function managedUser(ctx: Ctx, id: string): Promise<UserRow> {
  const { data, error } = await ctx.db.from("users").select("*").eq("id", id).maybeSingle();
  if (error) dbError(error);
  if (!data || data.deleted_at) throw notFound("User not found");
  if (data.role === "admin") throw forbidden("Admin accounts can only be managed with the owner’s admin tool.");
  return data;
}
export async function countOrders(ctx: Ctx, id: string) {
  const { count, error } = await ctx.db.from("orders").select("order_id", { count: "exact", head: true }).eq("placed_by", id);
  if (error) dbError(error); return count ?? 0;
}

export async function userRows(ctx: Ctx, filters: { role?: "dealer" | "salesman"; includeDeleted?: boolean; status?: "active" | "inactive" | "all" }) {
  return readAllPages((start, end) => {
    let query = ctx.db.from("users").select("*").in("role", ["dealer", "salesman"]).order("full_name").order("id");
    if (filters.role) query = query.eq("role", filters.role);
    if (!filters.includeDeleted) query = query.is("deleted_at", null);
    if (filters.status && filters.status !== "all") query = query.eq("is_active", filters.status === "active");
    return query.range(start, end);
  });
}
export async function dealerAssignments(ctx: Ctx, salespersonId?: string) {
  const rows = await readAllPages((start, end) => {
    let query = ctx.db.from("salesperson_dealers").select("salesperson_id,dealer_id").order("salesperson_id").order("dealer_id");
    if (salespersonId) query = query.eq("salesperson_id", salespersonId);
    return query.range(start, end);
  });
  const assignments = new Map<string, string[]>();
  for (const row of rows) {
    const ids = assignments.get(row.salesperson_id) ?? [];
    ids.push(row.dealer_id);
    assignments.set(row.salesperson_id, ids);
  }
  return assignments;
}

export function userIdByEmail(db: Ctx['db'], email: string, excludingId?: string) {
  let query = db.from('users').select('id').eq('email', email);
  if (excludingId) query = query.neq('id', excludingId);
  return query.maybeSingle();
}

export function saveManagedProfile(db: Ctx['db'], args: Database['public']['Functions']['save_managed_user']['Args']) {
  return db.rpc('save_managed_user', args);
}

export function softDeleteUserRow(db: Ctx['db'], id: string, deletedAt: string) {
  return db.from('users').update({ deleted_at: deletedAt }).eq('id', id);
}
