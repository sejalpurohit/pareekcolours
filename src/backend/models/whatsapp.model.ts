import 'server-only';
import type { Ctx } from '@backend/http/context';
import type { Database, OrderRow } from '@backend/db/database.types';

export function claimWhatsAppOrders(db: Ctx['db'], args: Database['public']['Functions']['claim_whatsapp_orders']['Args']) {
  return db.rpc('claim_whatsapp_orders', args);
}

export function updateClaimedOrders(db: Ctx['db'], claimId: string, patch: Partial<OrderRow>) {
  return db.from('orders').update(patch).eq('whatsapp_message_id', claimId);
}

export function recordWhatsAppDelivery(db: Ctx['db'], messageId: string, patch: Partial<OrderRow>) {
  return db.from('orders').update(patch).eq('whatsapp_message_id', messageId).select('order_id');
}

export function pendingWhatsAppClaims(db: Ctx['db']) {
  return db.from('orders').select('order_id', {count: 'exact', head: true}).like('whatsapp_message_id', 'claim:%').in('whatsapp_status', ['not_sent', 'waiting']);
}

export function recordAdminHi(db: Ctx['db'], at: string, number: string) {
  return db.rpc('record_admin_hi', {p_at: at, p_number: number});
}

export function queuedWhatsAppOrders(db: Ctx['db'], start: number, end: number) {
  return db.from('orders').select('order_id').eq('whatsapp_status', 'waiting').is('whatsapp_message_id', null).order('created_at').range(start, end);
}
