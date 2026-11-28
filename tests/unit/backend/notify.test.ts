import { afterEach, expect, test, vi } from 'vitest';
import { notifyNewOrder } from '@backend/notifications/notifyNewOrder';
import { isTrustedPushEndpoint } from '@backend/notifications/push';
import type { OrderDetail } from '@shared/api-types';
const order = {orderId: 'ORD-7K3F9Q', placedBy: {fullName: 'Ramesh Patel', role: 'dealer'}, items: [{product: 'A'}, {product: 'B'}, {product: 'A'}]} as OrderDetail;
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });
test('sends distinct product count and correct order link', async () => {
  const sendPush = vi.fn().mockResolvedValue(undefined);
  await notifyNewOrder(order.orderId, {loadOrder: async () => order, sendPush});
  expect(sendPush).toHaveBeenCalledWith({title: 'New order ORD-7K3F9Q', body: 'From Ramesh Patel (Dealer), 2 products', url: '/admin/orders/ORD-7K3F9Q'});
});
test('notification failures never reject an accepted order and time out after 5 seconds', async () => {
  vi.useFakeTimers(); vi.spyOn(console, 'error').mockImplementation(() => {});
  const promise = notifyNewOrder(order.orderId, {loadOrder: async () => order, sendPush: () => new Promise(() => {}), sendWhatsApp: async () => { throw new Error('down'); }});
  await vi.advanceTimersByTimeAsync(5001);
  await expect(promise).resolves.toBeUndefined();
});
test('trusted push endpoints reject arbitrary hosts, credentials, IPs and lookalikes', () => {
  expect(isTrustedPushEndpoint('https://fcm.googleapis.com/fcm/send/abc')).toBe(true);
  expect(isTrustedPushEndpoint('https://web.push.apple.com/abc')).toBe(true);
  for (const endpoint of ['https://127.0.0.1/x', 'http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.evil.test/x', 'https://user@fcm.googleapis.com/x', 'https://example.com/x']) expect(isTrustedPushEndpoint(endpoint)).toBe(false);
});
