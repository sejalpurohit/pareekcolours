import "server-only";
import { recordAlertTimeout } from '@backend/models/notifications.model';
import type { OrderDetail } from "@shared/api-types";
import { sendPushToAdmins, type PushPayload } from "./push";
import { loadNotificationOrder } from "./order";
import { withTimeout } from "./timeout";
import { sendWhatsAppForOrder } from "./whatsapp/sender";
import { adminClient } from "@backend/db/adminClient";
export type NotifyDeps = {loadOrder(id: string): Promise<OrderDetail>; sendPush(payload: PushPayload): Promise<unknown>; sendWhatsApp?(orderId: string): Promise<unknown>};
export async function notifyNewOrder(orderId: string, deps?: NotifyDeps): Promise<void> {
  const services = deps ?? {loadOrder: loadNotificationOrder, sendPush: sendPushToAdmins, sendWhatsApp: sendWhatsAppForOrder};
  try {
    const order = await withTimeout(services.loadOrder(orderId), 5000);
    const count = new Set(order.items.map(i => i.product)).size;
    const role = order.placedBy.role[0].toUpperCase() + order.placedBy.role.slice(1);
    const settled = await Promise.allSettled([
      withTimeout(Promise.resolve().then(() => services.sendPush({title: `New order ${orderId}`, body: `From ${order.placedBy.fullName} (${role}), ${count} product${count === 1 ? "" : "s"}`, url: `/admin/orders/${orderId}`})), 5000),
      withTimeout(Promise.resolve().then(() => services.sendWhatsApp?.(orderId)), 5000),
    ]);
    for (const [index, result] of settled.entries()) {
      if (result.status === "rejected") {
        console.error(index === 0 ? "Push alert failed" : "WhatsApp alert failed", result.reason instanceof Error ? result.reason.message : "Unknown error");
        if (index === 1 && !deps) await recordAlertTimeout(adminClient(), orderId, new Date().toISOString());
      }
    }
  } catch (e) { console.error("New-order notification failed", e instanceof Error ? e.message : "Unknown error"); }
}
