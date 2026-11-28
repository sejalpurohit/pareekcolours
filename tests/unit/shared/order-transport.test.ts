import { expect, test } from 'vitest';
import { newOrderSchema } from '@shared/schemas/order';

const transportId = '40000000-0000-4000-8000-000000000001';
const base = { deliveryAddress: { line1: '12 Strand Road', line2: '', pincode: '700001', city: 'Kolkata', state: 'West Bengal', country: 'IN' }, items: [{ product: 'Paint', shade: null, packSize: '4 L', quantity: 2 }] };

test('transport delivery requires a valid selected directory identifier', () => {
  expect(newOrderSchema.parse({ ...base, deliveryType: 'transport', transportId }).transportId).toBe(transportId);
  for (const value of [undefined, null, '', 'not-a-uuid']) {
    const parsed = newOrderSchema.safeParse({ ...base, deliveryType: 'transport', transportId: value });
    expect(parsed.success).toBe(false);
    if (!parsed.success) expect(parsed.error.issues.some(issue => issue.path.join('.') === 'transportId')).toBe(true);
  }
});

test('direct delivery defaults to no transport and rejects a stale selection', () => {
  expect(newOrderSchema.parse({ ...base, deliveryType: 'direct_delivery' }).transportId).toBeNull();
  expect(newOrderSchema.parse({ ...base, deliveryType: 'direct_delivery', transportId: null }).transportId).toBeNull();
  expect(newOrderSchema.safeParse({ ...base, deliveryType: 'direct_delivery', transportId }).success).toBe(false);
});

test('transport selection does not accept a client transport snapshot', () => {
  const parsed = newOrderSchema.parse({ ...base, deliveryType: 'transport', transportId, transport: { id: transportId, name: 'Spoof' }, transportName: 'Spoof' });
  expect(parsed).not.toHaveProperty('transport');
  expect(parsed).not.toHaveProperty('transportName');
});

test.each(['direct_delivery', 'transport'] as const)('%s allows absent or null order addresses without weakening supplied-address validation', deliveryType => {
  const selectedTransport = deliveryType === 'transport' ? transportId : null;
  for (const deliveryAddress of [undefined, null]) {
    expect(newOrderSchema.parse({ ...base, deliveryType, transportId: selectedTransport, deliveryAddress }).deliveryAddress).toBeNull();
  }
  expect(newOrderSchema.parse({ ...base, deliveryType, transportId: selectedTransport }).deliveryAddress).toEqual(base.deliveryAddress);
  for (const deliveryAddress of [{}, { ...base.deliveryAddress, city: '' }, { ...base.deliveryAddress, country: 'US' }]) {
    expect(newOrderSchema.safeParse({ ...base, deliveryType, transportId: selectedTransport, deliveryAddress }).success).toBe(false);
  }
});
