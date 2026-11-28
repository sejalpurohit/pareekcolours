import "server-only";
import { notificationClock, inboxRows, notificationPeople, markInboxSeen } from '@backend/models/notifications.model';
import type { Ctx } from "@backend/http/context";
import { requireAdmin } from "@backend/auth/session";
import { adminClient } from "@backend/db/adminClient";
import { dbError } from "@backend/http/errors";
import type { Inbox, InboxItem } from "@shared/api-types";
export async function getInbox(ctx: Ctx, at?: Date): Promise<Inbox> {
  await requireAdmin(ctx);
  const clock = at ? null : await notificationClock(adminClient());
  if (clock?.error) dbError(clock.error);
  const now = at ?? new Date(clock!.data!);
  const since = new Date(now.getTime() - 30 * 86400e3).toISOString();
  const [created, changed, seen] = await inboxRows(ctx.db, ctx.user.id, since, now.toISOString());
  for (const result of [created, changed, seen]) if (result.error) dbError(result.error);
  const ids = [...new Set([...(created.data ?? []).map(o => o.placed_by), ...(changed.data ?? []).map(o => o.status_changed_by).filter((id): id is string => Boolean(id))])];
  const people = ids.length ? await notificationPeople(ctx.db, ids) : {data: [], error: null};
  if (people.error) dbError(people.error);
  const peopleById = new Map((people.data ?? []).map(u => [u.id, {fullName: u.full_name, role: u.role}]));
  const seenAt = seen.data?.notifications_seen_at ?? now.toISOString();
  const items: InboxItem[] = [];
  for (const o of created.data ?? []) {
    const actor = peopleById.get(o.placed_by);
    if (actor) items.push({type: "new_order", orderId: o.order_id, actor, at: o.created_at, unread: new Date(o.created_at).getTime() > new Date(seenAt).getTime()});
  }
  for (const o of changed.data ?? []) {
    const actor = o.status_changed_by && peopleById.get(o.status_changed_by);
    if (actor && o.status_changed_at) items.push({type: "status_changed", orderId: o.order_id, actor, status: o.status, at: o.status_changed_at, unread: new Date(o.status_changed_at).getTime() > new Date(seenAt).getTime()});
  }
  items.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
  const limited = items.slice(0, 100);
  return {items: limited, unreadCount: limited.filter(i => i.unread).length};
}
export async function markSeen(ctx: Ctx, now?: Date): Promise<void> {
  await requireAdmin(ctx);
  const {error} = await markInboxSeen(adminClient(), {p_user_id: ctx.user.id, ...(now ? {p_at: now.toISOString()} : {})});
  if (error) dbError(error);
}
