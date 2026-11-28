import "server-only";
import type { Ctx } from "@backend/http/context";
import type { Json } from "@backend/db/database.types";
import { adminClient } from "@backend/db/adminClient";
import { requireActive, requireAdmin } from "@backend/auth/session";
import { AppError, dbError, forbidden, notFound, badRequest } from "@backend/http/errors";
import { newOrderSchema, orderListQuerySchema, statusChangeSchema, type OrderListQuery } from "@shared/schemas/order";
import { ORDER_STATUSES } from "@shared/order-status";
import { istMonthKey, istDayStartUtc } from "@shared/format";
import type { OrderStatus } from "@shared/types";
import type { OrderDetail, OrderListPage, OrderSummary, OrderPerson } from "@shared/api-types";
import { orderRows, itemRows, orderPeopleRows, createOrderRecord, createdOrderRow, orderProductNames, orderProductQualities, orderRow, orderStatusCounts, orderCountBetween, updateOrderStatus } from "@backend/models/orders.model";
import { toOrderItem, toOrderSnapshot } from "./orders.mapper";
import { listCatalog } from "@backend/catalog/catalog.service";
import { getOrderItemError } from "@shared/product-options";
async function people(ids: string[]): Promise<Map<string, OrderPerson>> {
  if (!ids.length) return new Map();
  // Only called after the order query passed RLS, and returns public display fields only.
  const { data, error } = await orderPeopleRows(adminClient(), ids);
  if (error) dbError(error);
  return new Map((data ?? []).map(u => [u.id, { id: u.id, fullName: u.full_name, role: u.role, details: u.details, deletedAt: u.deleted_at }]));
}
export async function createOrder(ctx: Ctx, input: unknown): Promise<{ orderId: string; status: "created"; createdAt: string }> {
  await requireActive(ctx); if (ctx.user.role === "admin") throw forbidden();
  const parsed = newOrderSchema.parse(input);
  const { data: orderId, error } = await createOrderRecord(ctx.db, { p_delivery_type: parsed.deliveryType, p_remark: parsed.remark ?? "", p_items: parsed.items as Json, p_delivery_address: parsed.deliveryAddress, p_transport_id: parsed.transportId });
  if (error) {
    if (error.message.includes("transport_unavailable")) {
      throw new AppError("transport_unavailable", 400, "The selected transport is no longer available. Choose another transport.", { transportId: "Choose an active transport" });
    }
    if (error.message.includes("transport_required")) throw badRequest("Choose a transport.", { transportId: "Choose a transport" });
    if (error.message.includes("invalid_transport")) throw badRequest("Direct delivery cannot use a transport.", { transportId: "Choose Transport delivery or clear the transport" });
    if (error.message.includes("item_unavailable")) {
      const catalog = await listCatalog(ctx);
      for (const line of parsed.items) {
        const itemError = getOrderItemError(catalog, line);
        if (itemError) {
          const selection = [line.product, line.quality, line.shade, line.packSize].filter(Boolean).join(" / ");
          throw new AppError("item_unavailable", 400, `‘${selection}’ is no longer available — ${itemError}`);
        }
      }
      throw new AppError("item_unavailable", 400, "An item is no longer available. Please choose again.");
    }
    dbError(error);
  }
  const { data: order, error: readError } = await createdOrderRow(ctx.db, orderId!);
  if (readError) dbError(readError);
  return { orderId: orderId!, status: "created", createdAt: order!.created_at };
}
export async function listOrderProducts(ctx: Ctx, product?: string): Promise<{ products: string[]; qualities?: (string | null)[] }> {
  await requireAdmin(ctx);
  const selectedProduct = orderListQuerySchema.parse({ product }).product;
  const [names, qualities] = await Promise.all([
    orderProductNames(ctx.db),
    selectedProduct ? orderProductQualities(ctx.db, selectedProduct) : Promise.resolve(null),
  ]);
  if (names.error) dbError(names.error);
  if (qualities?.error) dbError(qualities.error);
  return { products: names.data ?? [], ...(qualities ? { qualities: qualities.data ?? [] } : {}) };
}
export async function listOrders(ctx: Ctx, query: Partial<OrderListQuery> = {}): Promise<OrderListPage> {
  await requireActive(ctx); const q = orderListQuerySchema.parse(query);
  const { rows, total } = await orderRows(ctx, q); const items = await itemRows(ctx, rows.map(o => o.order_id));
  const persons = await people(rows.map(o => o.placed_by));
  return { page: q.page, pageSize: q.pageSize, total, orders: rows.map(o => {
    const lines = items.filter(i => i.order_id === o.order_id);
    const placedBy = persons.get(o.placed_by); if (!placedBy) throw new Error("Missing order owner");
    return { orderId: o.order_id, createdAt: o.created_at, status: o.status, placedBy, firstProduct: lines[0]?.product ?? "", productCount: new Set(lines.map(i => i.product)).size, itemCount: lines.length };
  }) };
}
export async function getOrder(ctx: Ctx, orderId: string): Promise<OrderDetail> {
  await requireActive(ctx);
  const { data: o, error } = await orderRow(ctx.db, orderId);
  if (error) dbError(error); if (!o) throw notFound();
  const [items, persons] = await Promise.all([itemRows(ctx, [orderId]), people([o.placed_by, ...(o.status_changed_by ? [o.status_changed_by] : [])])]);
  const placedBy = persons.get(o.placed_by); if (!placedBy) throw new Error("Missing order owner");
  const changedBy = o.status_changed_by ? persons.get(o.status_changed_by) : null;
  return { ...toOrderSnapshot(o), placedBy,
    statusChangedBy: changedBy ? { id: changedBy.id, fullName: changedBy.fullName } : null,
    items: items.map(toOrderItem),
    ...(ctx.user.role === "admin" ? { whatsapp: { status: o.whatsapp_status, error: o.whatsapp_error } } : {}),
  };
}
export async function orderSummary(ctx: Ctx, now = new Date()): Promise<OrderSummary> {
  await requireActive(ctx);
  const month = istMonthKey(now); const start = istDayStartUtc(`${month}-01`).toISOString();
  const [year, m] = month.split("-").map(Number); const next = istDayStartUtc(`${m === 12 ? year + 1 : year}-${String(m === 12 ? 1 : m + 1).padStart(2, "0")}-01`).toISOString();
  const [summary, monthCount] = await Promise.all([
    orderStatusCounts(ctx.db),
    orderCountBetween(ctx.db, start, next),
  ]);
  if (summary.error) dbError(summary.error); if (monthCount.error) dbError(monthCount.error);
  const counts = Object.fromEntries(ORDER_STATUSES.map(status => [status, 0])) as Record<OrderStatus, number>;
  for (const row of summary.data ?? []) counts[row.status] = Number(row.count);
  return { total: Object.values(counts).reduce((a, b) => a + b, 0), thisMonth: monthCount.count ?? 0, counts };
}
export async function changeStatus(ctx: Ctx, orderId: string, status: OrderStatus): Promise<{ orderId: string; status: OrderStatus; statusChangedAt: string }> {
  await requireAdmin(ctx);
  const parsed = statusChangeSchema.safeParse({ status }); if (!parsed.success) throw badRequest("Choose a valid order status.");
  const statusChangedAt = new Date().toISOString();
  const { data, error } = await updateOrderStatus(ctx.db, orderId, status, statusChangedAt, ctx.user.id);
  if (error) dbError(error); if (!data) throw notFound();
  return { orderId, status, statusChangedAt };
}
