import "server-only";
import { whatsappRecipient } from '@backend/models/settings.model';
import { recordWhatsAppDelivery, pendingWhatsAppClaims, recordAdminHi, queuedWhatsAppOrders } from '@backend/models/whatsapp.model';
import { z } from "zod";
import { adminClient } from "@backend/db/adminClient";
import { AppError, dbError } from "@backend/http/errors";
import { sameNumber } from "./phone";
import { sendWhatsAppForOrders, type WhatsAppDeps } from "./sender";
const valueSchema = z.object({
  messages: z.array(z.object({from: z.string(), timestamp: z.string().optional()})).optional(),
  statuses: z.array(z.object({id: z.string(), status: z.string(), errors: z.array(z.object({code: z.number().optional(), title: z.string().optional(), message: z.string().optional()})).optional()})).optional(),
});
const payloadSchema = z.object({entry: z.array(z.object({changes: z.array(z.object({value: valueSchema}))})).optional()});
export async function handleWebhookEvent(payload: unknown, deps: WhatsAppDeps = {}): Promise<void> {
  const parsed = payloadSchema.safeParse(payload);
  if (!parsed.success) return;
  const db = adminClient();
  const {data: settings, error} = await whatsappRecipient(db);
  if (error) dbError(error);
  const now = deps.now ?? new Date();
  let receivedAt: Date | null = null;
  for (const entry of parsed.data.entry ?? []) for (const change of entry.changes) {
    for (const message of change.value.messages ?? []) {
      if (!settings?.admin_whatsapp_number || !sameNumber(message.from, settings.admin_whatsapp_number)) continue;
      const at = message.timestamp ? new Date(Number(message.timestamp) * 1000) : now;
      // Meta retries old events. Replayed deliveries must not reopen a closed
      // customer-service window or regress the latest incoming timestamp.
      if (!Number.isFinite(at.getTime()) || at.getTime() > now.getTime() + 60e3 || now.getTime() - at.getTime() >= 24 * 3600e3) continue;
      const bounded = new Date(Math.min(at.getTime(), now.getTime()));
      if (!receivedAt || receivedAt < bounded) receivedAt = bounded;
    }
    for (const status of change.value.statuses ?? []) {
      if (status.status !== "delivered" && status.status !== "failed") continue;
      const detail = (status.errors ?? []).map(e => `${e.code ?? ""} ${e.message ?? e.title ?? "Delivery failed"}`.trim()).join("; ");
      const result = await recordWhatsAppDelivery(db, status.id, {whatsapp_status: status.status === "delivered" ? "sent" : "failed", whatsapp_error: status.status === "failed" ? detail || "WhatsApp delivery failed" : null, whatsapp_attempted_at: now.toISOString()});
      if (result.error) dbError(result.error);
      if (!result.data?.length) {
        // A callback may beat the sender's write of the real Meta message ID.
        // Return a retryable failure while a send is in flight, rather than
        // acknowledging and silently losing that delivery result.
        const pending = await pendingWhatsAppClaims(db);
        if (pending.error) dbError(pending.error);
        if (pending.count) throw new AppError("delivery_pending", 503, "Message confirmation is still being recorded. Retry this event.");
      }
    }
  }
  if (receivedAt && settings?.admin_whatsapp_number) {
    const updated = await recordAdminHi(db, receivedAt.toISOString(), settings.admin_whatsapp_number);
    if (updated.error) dbError(updated.error);
    // Read every queued order in pages; the API's default row cap must not
    // silently leave a backlog behind after a long pause.
    const ids: string[] = [];
    for (let start = 0; ; start += 500) {
      const result = await queuedWhatsAppOrders(db, start, start + 499);
      if (result.error) dbError(result.error);
      ids.push(...(result.data ?? []).map(o => o.order_id));
      if ((result.data?.length ?? 0) < 500) break;
    }
    await sendWhatsAppForOrders(ids, deps);
  }
}
