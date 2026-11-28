import "server-only";
import type { Role } from "@shared/types";
export function newOrderText(o: {orderId: string; placedByName: string; placedByRole: Role; productCount: number; itemCount: number}, baseUrl: string): string {
  const role = o.placedByRole[0].toUpperCase() + o.placedByRole.slice(1);
  return `🆕 New order ${o.orderId}\nFrom: ${o.placedByName} (${role})\n${o.productCount} product${o.productCount === 1 ? "" : "s"}, ${o.itemCount} item${o.itemCount === 1 ? "" : "s"}\nView: ${baseUrl.replace(/\/$/, "")}/admin/orders/${o.orderId}`;
}
export function combinedText(orderIds: string[], baseUrl: string): string {
  const shown = orderIds.slice(0, 100).join(", ");
  const remaining = orderIds.length > 100 ? ` and ${orderIds.length - 100} more` : "";
  return `You have ${orderIds.length} new orders: ${shown}${remaining}.\nView: ${baseUrl.replace(/\/$/, "")}/admin/orders?status=created`;
}
