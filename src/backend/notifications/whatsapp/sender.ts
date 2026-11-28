import "server-only";
import { claimWhatsAppOrders, updateClaimedOrders } from '@backend/models/whatsapp.model';
import { randomUUID } from "node:crypto";
import { adminClient } from "@backend/db/adminClient";
import { getEnv } from "@backend/config/env";
import { dbError } from "@backend/http/errors";
import { loadNotificationOrder } from "@backend/notifications/order";
import { createWhatsAppClient, type WhatsAppClient } from "./client";
import { combinedText, newOrderText } from "./messages";
import { withTimeout } from "@backend/notifications/timeout";
export type WhatsAppDeps = {client?: WhatsAppClient; now?: Date};
type Claim = {action: "skip" | "queue" | "send_text" | "send_template"; orderIds: string[]; number?: string};
export async function sendWhatsAppForOrders(orderIds: string[], deps: WhatsAppDeps = {}): Promise<void> {
  if (!orderIds.length) return;
  const db = adminClient();
  const claimId = `claim:${randomUUID()}`;
  const {data, error} = await claimWhatsAppOrders(db, {p_order_ids: orderIds, p_now: (deps.now ?? new Date()).toISOString(), p_claim_id: claimId});
  if (error) dbError(error);
  const claim = data as unknown as Claim;
  if (claim.action === "skip" || claim.action === "queue" || !claim.number) return;
  try {
    const env = getEnv();
    const client = deps.client ?? createWhatsAppClient(env);
    const first = await loadNotificationOrder(claim.orderIds[0]);
    let result: {messageId: string};
    if (claim.action === "send_template") {
      // A template has three fixed parameters. A queued batch is linked as a
      // single summary, so reserving one alert never sends multiple paid texts.
      result = await withTimeout(client.sendTemplate(claim.number, env.WHATSAPP_TEMPLATE_NAME, [
        claim.orderIds.length === 1 ? first.orderId : `${claim.orderIds.length} orders`,
        claim.orderIds.length === 1 ? first.placedBy.fullName : "your dealers and salesmen",
        `${env.APP_BASE_URL}/admin/orders${claim.orderIds.length === 1 ? `/${first.orderId}` : "?status=created"}`,
      ]), 4500);
    } else {
      const body = claim.orderIds.length > 1 ? combinedText(claim.orderIds, env.APP_BASE_URL) : newOrderText({
        orderId: first.orderId, placedByName: first.placedBy.fullName, placedByRole: first.placedBy.role,
        productCount: new Set(first.items.map(i => i.product)).size, itemCount: first.items.length,
      }, env.APP_BASE_URL);
      result = await withTimeout(client.sendText(claim.number, body), 4500);
    }
    const saved = await updateClaimedOrders(db, claimId, {whatsapp_status: "sent", whatsapp_message_id: result.messageId, whatsapp_error: null, whatsapp_attempted_at: (deps.now ?? new Date()).toISOString()});
    if (saved.error) dbError(saved.error);
  } catch (e) {
    const message = e instanceof Error ? e.message : "WhatsApp delivery failed";
    const saved = await updateClaimedOrders(db, claimId, {whatsapp_status: "failed", whatsapp_error: message.slice(0, 2000), whatsapp_attempted_at: (deps.now ?? new Date()).toISOString()});
    if (saved.error) console.error("Could not record WhatsApp failure", saved.error.code);
    console.error("WhatsApp alert failed", message);
  }
}
export async function sendWhatsAppForOrder(orderId: string, deps: WhatsAppDeps = {}): Promise<void> {
  return sendWhatsAppForOrders([orderId], deps);
}
