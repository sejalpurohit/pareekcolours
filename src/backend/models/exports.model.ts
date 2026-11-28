import 'server-only';
import type { Ctx } from '@backend/http/context';
import type { CatalogRow, OrderRow, OrderItemRow, UserRow } from '@backend/db/database.types';
import { readAllPages } from '@backend/db/pagination';

export type ExportUser = Pick<UserRow, 'id' | 'full_name' | 'email' | 'role' | 'details' | 'created_at' | 'deleted_at'>;

export async function exportRows(ctx: Ctx, dates: { from?: string; toExclusive?: string }) {
  const [orders, users, catalog] = await Promise.all([
    readAllPages<OrderRow>((start, end) => {
      let query = ctx.db.from("orders").select("*").order("created_at", {ascending: false}).order("order_id");
      if (dates.from) query = query.gte("created_at", dates.from);
      if (dates.toExclusive) query = query.lt("created_at", dates.toExclusive);
      return query.range(start, end);
    }, 500),
    readAllPages<ExportUser>((start, end) => ctx.db.from("users").select("id,full_name,email,role,details,created_at,deleted_at").order("created_at").order("id").range(start, end), 500),
    readAllPages<CatalogRow>((start, end) => ctx.db.from("catalog").select("*").order("created_at").order("id").range(start, end), 500),
  ]);
  const items: OrderItemRow[] = [];
  for (let start = 0; start < orders.length; start += 100) {
    const ids = orders.slice(start, start + 100).map(o => o.order_id);
    items.push(...await readAllPages<OrderItemRow>((from, to) => ctx.db.from("order_items").select("*").in("order_id", ids).order("order_id").order("position").range(from, to), 500));
  }
  return { orders, users, catalog, items };
}
