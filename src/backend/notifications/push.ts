import "server-only";
import { updatePushDevice, adminPushDevices } from '@backend/models/notifications.model';
import * as webpush from "web-push";
import type { Ctx } from "@backend/http/context";
import { requireAdmin } from "@backend/auth/session";
import { adminClient } from "@backend/db/adminClient";
import type { Json } from "@backend/db/database.types";
import { badRequest, dbError } from "@backend/http/errors";
import { getEnv } from "@backend/config/env";
import { pushSubscriptionSchema } from "@shared/schemas/settings";
export type PushPayload = {title: string; body: string; url: string};
export type PushSubscriptionJSON = {endpoint: string; keys: {p256dh: string; auth: string}};
function parseDevices(raw: Json): PushSubscriptionJSON[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap(device => {
    const result = pushSubscriptionSchema.safeParse({subscription: device});
    return result.success ? [result.data.subscription] : [];
  });
}
export function isTrustedPushEndpoint(endpoint: string): boolean {
  try {
    const u = new URL(endpoint);
    return u.protocol === "https:" && !u.username && !u.password && (!u.port || u.port === "443") && (
      u.hostname === "fcm.googleapis.com" || u.hostname === "android.googleapis.com" ||
      u.hostname.endsWith(".push.services.mozilla.com") || u.hostname === "updates.push.services.mozilla.com" ||
      u.hostname.endsWith(".push.apple.com") || u.hostname.endsWith(".notify.windows.com")
    );
  } catch { return false; }
}
export async function addPushDevice(ctx: Ctx, subscription: PushSubscriptionJSON): Promise<void> {
  await requireAdmin(ctx);
  const sub = pushSubscriptionSchema.parse({subscription}).subscription;
  if (!isTrustedPushEndpoint(sub.endpoint)) throw badRequest("This browser's notification provider is not supported.");
  const {error} = await updatePushDevice(adminClient(), {p_user_id: ctx.user.id, p_endpoint: sub.endpoint, p_device: {...sub, addedAt: new Date().toISOString()}});
  if (error) dbError(error);
}
export async function removePushDevice(ctx: Ctx, endpoint: string): Promise<void> {
  await requireAdmin(ctx);
  const {error} = await updatePushDevice(adminClient(), {p_user_id: ctx.user.id, p_endpoint: endpoint, p_device: null});
  if (error) dbError(error);
}
export async function sendPushToAdmins(payload: PushPayload, deps: {send?: typeof webpush.sendNotification} = {}): Promise<{sent: number; removed: number}> {
  const db = adminClient();
  const {data, error} = await adminPushDevices(db);
  if (error) dbError(error);
  const env = getEnv();
  const send = deps.send ?? webpush.sendNotification;
  let sent = 0; let removed = 0;
  await Promise.allSettled((data ?? []).flatMap(user => parseDevices(user.push_devices).map(async sub => {
    if (!isTrustedPushEndpoint(sub.endpoint) && !deps.send) return;
    try {
      await send(sub, JSON.stringify(payload), {TTL: 3600, timeout: 4500, vapidDetails: {subject: env.VAPID_SUBJECT, publicKey: env.NEXT_PUBLIC_VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY}});
      sent++;
    } catch (e) {
      const status = e && typeof e === "object" && "statusCode" in e ? e.statusCode : null;
      if (status === 404 || status === 410) {
        const result = await updatePushDevice(db, {p_user_id: user.id, p_endpoint: sub.endpoint, p_device: null});
        if (result.error) dbError(result.error);
        removed++;
      } else { console.error("Push notification failed", status ?? "network error"); }
    }
  })));
  return {sent, removed};
}
