import { expect, test } from 'vitest';
import { toOrderItem, toOrderSnapshot } from '@backend/orders/orders.mapper';

const address = { line1: '12 Strand Road', line2: '', pincode: '700001', city: 'Kolkata', state: 'West Bengal', country: 'IN' };
const saved = {
  order_id: 'ORD-234567', created_at: '2026-11-28T12:00:00Z', status: 'created' as const,
  delivery_type: 'transport' as const, delivery_address: address,
  transport_id: '40000000-0000-4000-8000-000000000001', transport_name: 'Original Transport',
  remark: null, status_changed_at: null,
  placed_by: 'private-owner-id', whatsapp_error: 'private-provider-detail',
};

test('snapshot mapping exposes saved business fields without leaking database-only metadata', () => {
  expect(toOrderSnapshot(saved)).toEqual({
    orderId: saved.order_id, createdAt: saved.created_at, status: 'created', deliveryType: 'transport',
    deliveryAddress: address, transport: { id: saved.transport_id, name: 'Original Transport' }, remark: null, statusChangedAt: null,
  });
});

test.each(['direct_delivery', 'transport'] as const)('historical %s snapshots retain missing address and transport values', deliveryType => {
  expect(toOrderSnapshot({ ...saved, delivery_type: deliveryType, delivery_address: null, transport_id: null, transport_name: null }))
    .toMatchObject({ deliveryType, deliveryAddress: null, transport: null });
});

test('saved addresses still use the shared India validation and optional-field defaults', () => {
  const deliveryAddress = { line1: ' 12 Strand Road ', pincode: '700001', city: ' Kolkata ', state: 'West Bengal', ignored: 'not part of an address' };
  expect(toOrderSnapshot({ ...saved, delivery_address: deliveryAddress }).deliveryAddress).toEqual(address);
  expect(() => toOrderSnapshot({ ...saved, delivery_address: { ...address, country: 'US' } })).toThrow();
});

test('item mapping retains numeric packs and absent independent options without database metadata', () => {
  const item = { order_id: saved.order_id, product: 'Paint', quality: null, shade: null, pack_size: '4 L', quantity: 2, position: 3 };
  expect(toOrderItem(item)).toEqual({ product: 'Paint', quality: null, shade: null, packSize: '4 L', quantity: 2 });
  expect(toOrderItem({ ...item, quality: 'Premium', shade: 'Ivory' })).toEqual({ product: 'Paint', quality: 'Premium', shade: 'Ivory', packSize: '4 L', quantity: 2 });
});
