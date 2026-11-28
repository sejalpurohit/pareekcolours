import 'server-only';
import type { Ctx } from '@backend/http/context';
import type { Database } from '@backend/db/database.types';

export function notificationClock(db: Ctx['db']) {
  return db.rpc('notification_time');
}

export function inboxRows(db: Ctx['db'], userId: string, since: string, now: string) {
  return Promise.all([
    db.from('orders').select('order_id,created_at,placed_by').gte('created_at', since).lte('created_at', now).order('created_at', {ascending: false}).limit(100),
    db.from('orders').select('order_id,status,status_changed_at,status_changed_by').gte('status_changed_at', since).lte('status_changed_at', now).neq('status_changed_by', userId).order('status_changed_at', {ascending: false}).limit(100),
    db.from('users').select('notifications_seen_at').eq('id', userId).single(),
  ]);
}

export function notificationPeople(db: Ctx['db'], ids: string[]) {
  return db.from('users').select('id,full_name,role').in('id', ids);
}

export function markInboxSeen(db: Ctx['db'], args: Database['public']['Functions']['mark_notifications_seen']['Args']) {
  return db.rpc('mark_notifications_seen', args);
}

export function notificationOrderRows(db: Ctx['db'], orderId: string, ownerId: string) {
  return Promise.all([
    db.from('users').select('id,full_name,role,details').eq('id', ownerId).single(),
    db.from('order_items').select('product,quality,shade,pack_size,quantity').eq('order_id', orderId).order('position'),
  ]);
}

export function updatePushDevice(db: Ctx['db'], args: Database['public']['Functions']['update_push_device']['Args']) {
  return db.rpc('update_push_device', args);
}

export function adminPushDevices(db: Ctx['db']) {
  return db.from('users').select('id,push_devices').eq('role', 'admin').is('deleted_at', null);
}

export function recordAlertTimeout(db: Ctx['db'], id: string, attemptedAt: string) {
  return db.from('orders').update({whatsapp_status: 'failed', whatsapp_error: 'Alert timed out. The order was saved successfully.', whatsapp_attempted_at: attemptedAt}).eq('order_id', id).neq('whatsapp_status', 'sent');
}
