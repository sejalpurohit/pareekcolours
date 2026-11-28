import { afterEach, expect, test, vi } from 'vitest';
import type { Ctx } from '@backend/http/context';
import type { Json, OrderRow } from '@backend/db/database.types';

vi.mock('@backend/auth/session', () => ({ requireActive: vi.fn(), requireAdmin: vi.fn() }));
vi.mock('@backend/db/adminClient', () => ({ adminClient: vi.fn() }));
vi.mock('@backend/models/orders.model', async importOriginal => ({ ...await importOriginal<typeof import('@backend/models/orders.model')>(), itemRows: vi.fn(), orderRows: vi.fn() }));
import { adminClient } from '@backend/db/adminClient';
import { itemRows } from '@backend/models/orders.model';
import { createOrder, getOrder } from '@backend/orders/orders.service';
import { loadNotificationOrder } from '@backend/notifications/order';

const address = { line1: '12 Strand Road', line2: '', pincode: '700001', city: 'Kolkata', state: 'West Bengal', country: 'IN' as const };
const transportId = '40000000-0000-4000-8000-000000000001';
const person = { id: 'dealer-id', full_name: 'Dealer', role: 'dealer' as const, details: null, deleted_at: null };
const user = { id: person.id, email: 'dealer@example.test', fullName: person.full_name, role: person.role, details: null };
const items = [{ product: 'Paint', shade: null, quality: null, packSize: '4 L', quantity: 2 }];

function row(deliveryAddress: Json | null): OrderRow {
  return { order_id: 'ORD-234567', placed_by: person.id, created_at: '2026-11-28T12:00:00Z', status: 'created', delivery_type: 'transport', delivery_address: deliveryAddress, transport_id: null, transport_name: null, remark: null, status_changed_at: null, status_changed_by: null, whatsapp_status: 'not_sent', whatsapp_message_id: null, whatsapp_error: null, whatsapp_attempted_at: null };
}

function orderQuery(order: OrderRow) {
  return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: order, error: null }), single: async () => ({ data: order, error: null }) }) }) };
}

afterEach(() => vi.clearAllMocks());

test.each(['direct_delivery', 'transport'] as const)('%s sends a normalized India destination to the order transaction', async deliveryType => {
  const rpc = vi.fn().mockResolvedValue({ data: 'ORD-234567', error: null });
  const ctx = { user, db: { rpc, from: () => orderQuery(row(address)) } } as unknown as Ctx;
  const inputAddress = { line1: ' 12 Strand Road ', pincode: ' 700001 ', city: ' Kolkata ', state: ' West Bengal ' };

  await createOrder(ctx, { deliveryType, transportId: deliveryType === 'transport' ? transportId : null, deliveryAddress: inputAddress, items });

  expect(rpc).toHaveBeenCalledExactlyOnceWith('create_order', { p_delivery_type: deliveryType, p_remark: '', p_items: items, p_delivery_address: address, p_transport_id: deliveryType === 'transport' ? transportId : null });
});

test.each(['direct_delivery', 'transport'] as const)('%s rejects an invalid supplied address before creating an order', async deliveryType => {
  const rpc = vi.fn();
  const ctx = { user, db: { rpc } } as unknown as Ctx;
  for (const deliveryAddress of [{}, { ...address, pincode: '000000' }, { ...address, state: 'California' }, { ...address, country: 'US' }]) {
    await expect(createOrder(ctx, { deliveryType, transportId: deliveryType === 'transport' ? transportId : null, deliveryAddress, items })).rejects.toMatchObject({ name: 'ZodError' });
  }
  expect(rpc).not.toHaveBeenCalled();
});

test.each(['direct_delivery', 'transport'] as const)('%s sends a null destination when no address is entered', async deliveryType => {
  for (const deliveryAddress of [undefined, null]) {
    const rpc = vi.fn().mockResolvedValue({ data: 'ORD-234567', error: null });
    const ctx = { user, db: { rpc, from: () => orderQuery(row(null)) } } as unknown as Ctx;
    await createOrder(ctx, { deliveryType, transportId: deliveryType === 'transport' ? transportId : null, deliveryAddress, items });
    expect(rpc).toHaveBeenCalledExactlyOnceWith('create_order', { p_delivery_type: deliveryType, p_remark: '', p_items: items, p_delivery_address: null, p_transport_id: deliveryType === 'transport' ? transportId : null });
  }
});

test.each([address, null])('order details read the saved destination and preserve historical nulls (%j)', async deliveryAddress => {
  const ctx = { user, db: { from: () => orderQuery(row(deliveryAddress)) } } as unknown as Ctx;
  vi.mocked(itemRows).mockResolvedValue([]);
  vi.mocked(adminClient).mockReturnValue({ from: () => ({ select: () => ({ in: async () => ({ data: [person], error: null }) }) }) } as unknown as ReturnType<typeof adminClient>);

  expect((await getOrder(ctx, 'ORD-234567')).deliveryAddress).toEqual(deliveryAddress);
});

test.each([address, null])('notification order reads use the same saved destination (%j)', async deliveryAddress => {
  const db = { from: (table: string) => {
    if (table === 'orders') return orderQuery(row(deliveryAddress));
    if (table === 'users') return { select: () => ({ eq: () => ({ single: async () => ({ data: person, error: null }) }) }) };
    return { select: () => ({ eq: () => ({ order: async () => ({ data: [], error: null }) }) }) };
  } };
  vi.mocked(adminClient).mockReturnValue(db as unknown as ReturnType<typeof adminClient>);

  expect((await loadNotificationOrder('ORD-234567')).deliveryAddress).toEqual(deliveryAddress);
});

test('order reads validate stored destination data instead of trusting malformed JSON', async () => {
  const ctx = { user, db: { from: () => orderQuery(row({ ...address, city: 42 })) } } as unknown as Ctx;
  vi.mocked(itemRows).mockResolvedValue([]);
  vi.mocked(adminClient).mockReturnValue({ from: () => ({ select: () => ({ in: async () => ({ data: [person], error: null }) }) }) } as unknown as ReturnType<typeof adminClient>);

  await expect(getOrder(ctx, 'ORD-234567')).rejects.toMatchObject({ name: 'ZodError' });
});

test('order details return the saved transport snapshot without reading current directory values', async () => {
  const saved = { ...row(address), transport_id: transportId, transport_name: 'Original Transport' };
  const ctx = { user, db: { from: () => orderQuery(saved) } } as unknown as Ctx;
  vi.mocked(itemRows).mockResolvedValue([]);
  const from = vi.fn(() => ({ select: () => ({ in: async () => ({ data: [person], error: null }) }) }));
  vi.mocked(adminClient).mockReturnValue({ from } as unknown as ReturnType<typeof adminClient>);
  expect((await getOrder(ctx, saved.order_id)).transport).toEqual({ id: transportId, name: 'Original Transport' });
  expect(from).toHaveBeenCalledExactlyOnceWith('users');
});

test('historical transport orders keep a null transport instead of inventing a selection', async () => {
  const ctx = { user, db: { from: () => orderQuery(row(address)) } } as unknown as Ctx;
  vi.mocked(itemRows).mockResolvedValue([]);
  vi.mocked(adminClient).mockReturnValue({ from: () => ({ select: () => ({ in: async () => ({ data: [person], error: null }) }) }) } as unknown as ReturnType<typeof adminClient>);
  expect((await getOrder(ctx, 'ORD-234567')).transport).toBeNull();
});

test.each([
  ['transport_unavailable', 'transport_unavailable', /no longer available/],
  ['transport_required', 'invalid_input', /Choose a transport/],
  ['invalid_transport', 'invalid_input', /Direct delivery/],
])('order transaction error %s gives actionable transport feedback', async (message, code, pattern) => {
  const rpc = vi.fn().mockResolvedValue({ data: null, error: { code: '22023', message } });
  const ctx = { user, db: { rpc } } as unknown as Ctx;
  await expect(createOrder(ctx, { deliveryType: 'transport', transportId, deliveryAddress: address, items }))
    .rejects.toMatchObject({ status: 400, code, message: expect.stringMatching(pattern), fields: { transportId: expect.any(String) } });
  expect(rpc).toHaveBeenCalledOnce();
});

test('client-supplied transport names never reach the authoritative order transaction', async () => {
  const rpc = vi.fn().mockResolvedValue({ data: 'ORD-234567', error: null });
  const ctx = { user, db: { rpc, from: () => orderQuery(row(address)) } } as unknown as Ctx;
  await createOrder(ctx, { deliveryType: 'transport', transportId, transportName: 'Spoofed transport', deliveryAddress: address, items });
  expect(rpc.mock.calls[0][1]).toEqual({ p_delivery_type: 'transport', p_transport_id: transportId, p_remark: '', p_items: items, p_delivery_address: address });
});
