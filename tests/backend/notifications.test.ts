import { expect, test, vi } from 'vitest';
import { adminClient } from '@backend/db/adminClient';
import { getInbox, markSeen } from '@backend/notifications/inbox.service';
import { getSettings, updateSettings } from '@backend/settings/settings.service';
import { addPushDevice, sendPushToAdmins } from '@backend/notifications/push';
import { sendWhatsAppForOrder } from '@backend/notifications/whatsapp/sender';
import { handleWebhookEvent } from '@backend/notifications/whatsapp/webhook';
import { getExportData } from '@backend/export/excelExport';
import { changeStatus } from '@backend/orders/orders.service';
import { istMonthKey } from '@shared/format';
import { ctxFor, makeOrder, insertOrderAt } from '../setup/db';
const mockClient = () => ({sendText: vi.fn().mockResolvedValue({messageId: `m-${crypto.randomUUID()}`}), sendTemplate: vi.fn().mockResolvedValue({messageId: 'template-id'})});
async function settings(patch: Record<string, unknown> = {}) {
  const {error} = await adminClient().from('settings').update({whatsapp_mode: 'free_only', admin_whatsapp_number: '+919876543210', admin_opted_in_at: new Date().toISOString(), last_admin_hi_at: null, free_messages_count: 0, free_messages_month: istMonthKey(new Date()), ...patch}).eq('id', true);
  if (error) throw error;
}
async function status(orderId: string) { const {data, error} = await adminClient().from('orders').select('whatsapp_status,whatsapp_message_id,whatsapp_error').eq('order_id', orderId).single(); if (error) throw error; return data!; }
test('inbox contains new orders and other-admin changes, but excludes own changes', async () => {
  const a1 = await ctxFor('admin1@example.com'); const a2 = await ctxFor('admin2@example.com');
  await markSeen(a1, new Date(Date.now() - 1000));
  const first = await makeOrder(); await changeStatus(a2, first.orderId, 'confirmed');
  const second = await makeOrder(); await changeStatus(a1, second.orderId, 'confirmed');
  const inbox = await getInbox(a1);
  expect(inbox.items.filter(i => i.unread).map(i => [i.type, i.orderId])).toEqual(expect.arrayContaining([['new_order', first.orderId], ['status_changed', first.orderId], ['new_order', second.orderId]]));
  expect(inbox.items.some(i => i.type === 'status_changed' && i.orderId === second.orderId)).toBe(false);
  await markSeen(a1); expect((await getInbox(a1)).unreadCount).toBe(0);
});
test('notification, settings, push and full export services reject dealers', async () => {
  const dealer = await ctxFor('dealer1@example.com');
  await expect(getInbox(dealer)).rejects.toMatchObject({status: 403});
  await expect(getSettings(dealer)).rejects.toMatchObject({status: 403});
  await expect(getExportData(dealer, {})).rejects.toMatchObject({status: 403});
  await expect(addPushDevice(dealer, {endpoint: 'https://fcm.googleapis.com/test', keys: {p256dh: 'key', auth: 'auth'}})).rejects.toMatchObject({status: 403});
});
test('saving a normalized recipient resets the old number’s customer-service window', async () => {
  await settings({last_admin_hi_at: new Date().toISOString()});
  const admin = await ctxFor('admin1@example.com');
  const saved = await updateSettings(admin, {adminWhatsappNumber: '98765 43211', adminOptedIn: true});
  expect(saved).toMatchObject({adminWhatsappNumber: '+919876543211', adminOptedIn: true, lastAdminHiAt: null});
  await expect(updateSettings(admin, {adminWhatsappNumber: '+44 7700 900123'})).rejects.toMatchObject({status: 400});
});
test('closed window queues; concurrent sends reserve only one final free slot', async () => {
  await settings(); const client = mockClient(); const queued = await makeOrder();
  await sendWhatsAppForOrder(queued.orderId, {client}); expect((await status(queued.orderId)).whatsapp_status).toBe('waiting'); expect(client.sendText).not.toHaveBeenCalled();
  await settings({last_admin_hi_at: new Date().toISOString(), free_messages_count: 999});
  const a = await makeOrder(); const b = await makeOrder();
  await Promise.all([sendWhatsAppForOrder(a.orderId, {client}), sendWhatsAppForOrder(b.orderId, {client})]);
  expect(client.sendText).toHaveBeenCalledTimes(1); expect(client.sendTemplate).not.toHaveBeenCalled();
  expect([(await status(a.orderId)).whatsapp_status, (await status(b.orderId)).whatsapp_status].sort()).toEqual(['sent', 'waiting']);
  const {data} = await adminClient().from('settings').select('free_messages_count').eq('id', true).single(); expect(data?.free_messages_count).toBe(1000);
});
test('same order cannot be claimed twice and a new IST month resets the counter', async () => {
  await settings({last_admin_hi_at: new Date().toISOString(), free_messages_count: 1000, free_messages_month: '2020-01'});
  const client = mockClient(); const order = await makeOrder();
  await Promise.all([sendWhatsAppForOrder(order.orderId, {client}), sendWhatsAppForOrder(order.orderId, {client})]);
  expect(client.sendText).toHaveBeenCalledTimes(1);
  const {data} = await adminClient().from('settings').select('free_messages_count,free_messages_month').eq('id', true).single(); expect(data).toMatchObject({free_messages_count: 1, free_messages_month: istMonthKey(new Date())});
});
test('WhatsApp error is recorded without rejecting the accepted order', async () => {
  await settings({last_admin_hi_at: new Date().toISOString()}); const order = await makeOrder(); const client = mockClient(); client.sendText.mockRejectedValue(new Error('131026 Undeliverable'));
  await expect(sendWhatsAppForOrder(order.orderId, {client})).resolves.toBeUndefined();
  expect(await status(order.orderId)).toMatchObject({whatsapp_status: 'failed', whatsapp_error: expect.stringContaining('131026')});
});
test('admin inbound message sends queued orders once; stale and different senders do not open the window', async () => {
  await settings(); const client = mockClient(); const a = await makeOrder(); const b = await makeOrder();
  await Promise.all([sendWhatsAppForOrder(a.orderId, {client}), sendWhatsAppForOrder(b.orderId, {client})]);
  const inbound = (from: string, time = Date.now()) => ({entry: [{changes: [{value: {messages: [{from, timestamp: String(Math.floor(time / 1000)), text: {body: 'hi'}}]}}]}]});
  await handleWebhookEvent(inbound('919999999999'), {client}); await handleWebhookEvent(inbound('919876543210', Date.now() - 25 * 3600e3), {client});
  expect((await adminClient().from('settings').select('last_admin_hi_at').eq('id', true).single()).data?.last_admin_hi_at).toBeNull();
  await handleWebhookEvent(inbound('919876543210'), {client}); expect(client.sendText).toHaveBeenCalledTimes(1);
  expect((await status(a.orderId)).whatsapp_status).toBe('sent'); expect((await status(b.orderId)).whatsapp_status).toBe('sent');
  await handleWebhookEvent({entry: [{changes: [{value: {statuses: [{id: (await status(a.orderId)).whatsapp_message_id, status: 'failed', errors: [{code: 131047, message: 'Re-engagement message'}]}]}}]}]}, {client});
  expect((await status(a.orderId)).whatsapp_error).toContain('131047');
});
test('expired push subscriptions are removed', async () => {
  const admin = await ctxFor('admin1@example.com'); const endpoint = `https://fcm.googleapis.com/fcm/send/${crypto.randomUUID()}`;
  await addPushDevice(admin, {endpoint, keys: {p256dh: 'key', auth: 'auth'}});
  const send = vi.fn().mockRejectedValue(Object.assign(new Error('Gone'), {statusCode: 410}));
  expect((await sendPushToAdmins({title: 't', body: 'b', url: '/'}, {send})).removed).toBeGreaterThanOrEqual(1);
  expect(JSON.stringify((await adminClient().from('users').select('push_devices').eq('id', admin.user.id).single()).data)).not.toContain(endpoint);
});
test('export date range includes the full selected IST day', async () => {
  const orderId = await insertOrderAt('2026-11-13T19:00:00Z'); const admin = await ctxFor('admin1@example.com');
  expect((await getExportData(admin, {from: '2026-11-14', to: '2026-11-14'})).orders.map(o => o.orderId)).toContain(orderId);
  expect((await getExportData(admin, {from: '2026-11-13', to: '2026-11-13'})).orders.map(o => o.orderId)).not.toContain(orderId);
});
test('a newly failed alert on an old order uses the failure time in Settings', async () => {
  await settings({last_admin_hi_at: new Date().toISOString()});
  const orderId = await insertOrderAt('2025-01-01T00:00:00Z'); const client = mockClient(); client.sendText.mockRejectedValue(new Error('Recent failure for old order'));
  const now = new Date(); await sendWhatsAppForOrder(orderId, {client, now});
  const health = await getSettings(await ctxFor('admin1@example.com'));
  expect(health.lastFailure).toMatchObject({orderId, error: 'Recent failure for old order'});
  expect(new Date(health.lastFailure!.at).getTime()).toBe(now.getTime());
});
test('a callback racing the message-ID save is retried instead of silently dropped', async () => {
  const order = await makeOrder(); const messageId = `race-${crypto.randomUUID()}`;
  await adminClient().from('orders').update({whatsapp_message_id: 'claim:pending-test'}).eq('order_id', order.orderId);
  const callback = {entry: [{changes: [{value: {statuses: [{id: messageId, status: 'failed', errors: [{code: 131047, message: 'Window closed'}]}]}}]}]};
  await expect(handleWebhookEvent(callback, {client: mockClient()})).rejects.toMatchObject({status: 503});
  await adminClient().from('orders').update({whatsapp_message_id: messageId, whatsapp_status: 'sent'}).eq('order_id', order.orderId);
  await handleWebhookEvent(callback, {client: mockClient()});
  expect(await status(order.orderId)).toMatchObject({whatsapp_status: 'failed', whatsapp_error: expect.stringContaining('131047')});
});
