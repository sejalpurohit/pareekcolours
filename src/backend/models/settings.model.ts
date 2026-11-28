import 'server-only';
import type { Ctx } from '@backend/http/context';
import type { SettingsRow } from '@backend/db/database.types';

export function settingsSummaryRows(db: Ctx['db']) {
  return Promise.all([
    db.from('settings').select('*').eq('id', true).single(),
    db.from('orders').select('order_id', {count: 'exact', head: true}).eq('whatsapp_status', 'waiting'),
    db.from('orders').select('order_id,whatsapp_error,created_at,whatsapp_attempted_at').eq('whatsapp_status', 'failed').order('whatsapp_attempted_at', {ascending: false, nullsFirst: false}).limit(1).maybeSingle(),
  ]);
}

export function whatsappRecipient(db: Ctx['db']) {
  return db.from('settings').select('admin_whatsapp_number').eq('id', true).single();
}

export function updateSettingsRow(db: Ctx['db'], updates: Partial<SettingsRow>, recipientGuard?: { previousNumber: string | null }) {
  let query = db.from('settings').update(updates).eq('id', true);
  // Match the recipient read by the service before changing its consent/window.
  if (recipientGuard) query = recipientGuard.previousNumber === null
    ? query.is('admin_whatsapp_number', null) : query.eq('admin_whatsapp_number', recipientGuard.previousNumber);
  return query.select('id');
}
