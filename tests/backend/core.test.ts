import { expect, test } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@backend/db/database.types';
import { adminClient } from '@backend/db/adminClient';
import { login } from '@backend/auth/login';
import { addCatalogItem, listCatalog, deleteCatalogItem } from '@backend/catalog/catalog.service';
import { createUser, updateUser, resetUserPassword, deleteUser } from '@backend/users/users.service';
import { createOrder, listOrders, getOrder, orderSummary, changeStatus } from '@backend/orders/orders.service';
import { ctxFor, makeOrder, uniq, addCatalog, testDeliveryAddress } from '../setup/db';
const admin = () => ctxFor('admin1@example.com');
const anon = () => createClient<Database>(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
test('login is case-insensitive and invalid credentials are generic', async () => {
  expect((await login(anon(), { email: 'Dealer1@Example.com', password: 'localpass123' })).role).toBe('dealer');
  for (const email of ['dealer1@example.com', 'nobody@example.com']) await expect(login(anon(), { email, password: 'wrongpass123' })).rejects.toMatchObject({ code: 'invalid_credentials', status: 401 });
  await expect(login(anon(), { email: 'dealer3@example.com', password: 'localpass123' })).rejects.toMatchObject({ code: 'account_deleted', status: 403 });
});
test('catalogue names normalize; live duplicates are rejected; deleted names can be re-added', async () => {
  const ctx = await admin(); const name = uniq('Ivory White');
  const item = await addCatalogItem(ctx, { type: 'shade', name: `  ${name.replace(' ', '   ')} ` }); expect(item.name).toBe(name);
  await expect(addCatalogItem(ctx, { type: 'shade', name: name.toUpperCase() })).rejects.toMatchObject({ status: 409 });
  await deleteCatalogItem(ctx, item.id);
  expect((await listCatalog(await ctxFor('dealer1@example.com'), { includeDeleted: true })).shades.map(s => s.id)).not.toContain(item.id);
  expect((await listCatalog(ctx, { includeDeleted: true })).shades.find(s => s.id === item.id)?.deletedAt).toBeTruthy();
  expect((await addCatalogItem(ctx, { type: 'shade', name })).id).not.toBe(item.id);
});
test('account create, email change, reset, and soft deletion preserve access rules', async () => {
  const ctx = await admin(); const email = `${uniq('user')}@example.com`; const nextEmail = `${uniq('next')}@example.com`;
  const u = await createUser(ctx, { fullName: 'Test Salesman', email, role: 'salesman', details: 'Firm, phone', password: 'password123' }); expect(u.orderCount).toBe(0);
  await expect(ctxFor(email, 'password123')).resolves.toBeTruthy();
  await updateUser(ctx, u.id, { email: nextEmail }); await expect(ctxFor(nextEmail, 'password123')).resolves.toBeTruthy();
  await resetUserPassword(ctx, u.id, 'newpassword123'); const live = await ctxFor(nextEmail, 'newpassword123');
  await deleteUser(ctx, u.id); await expect(ctxFor(nextEmail, 'newpassword123')).rejects.toMatchObject({ code: 'account_deleted' });
  expect((await live.db.from('orders').select('order_id')).data).toEqual([]);
});
test('orders are atomic, persist names, group lines, and expose status updates', async () => {
  const { ctx, orderId, transport } = await makeOrder(); const detail = await getOrder(ctx, orderId);
  expect(detail.items).toHaveLength(2); expect(detail).not.toHaveProperty('whatsapp');
  expect(detail.deliveryAddress).toEqual(testDeliveryAddress);
  expect(detail.transport).toEqual(transport);
  expect((await listOrders(ctx)).orders[0]).toMatchObject({ orderId, itemCount: 2, productCount: 1 });
  expect(await orderSummary(ctx)).toMatchObject({ total: 1, thisMonth: 1, counts: { created: 1 } });
  const a = await admin(); await changeStatus(a, orderId, 'in_transit'); await changeStatus(a, orderId, 'confirmed');
  expect(await getOrder(ctx, orderId)).toMatchObject({ status: 'confirmed', statusChangedBy: { id: a.user.id } });
  const first = detail.items[0];
  await expect(createOrder(ctx, { deliveryType: 'transport', transportId: transport.id, deliveryAddress: testDeliveryAddress, items: [{ ...first, shade: 'No Such Shade' }] })).rejects.toMatchObject({ code: 'item_unavailable', message: expect.stringContaining('No Such Shade') });
  expect((await orderSummary(ctx)).total).toBe(1);
});
test('database rejects zero and fractional quantities without a partial order', async () => {
  const { ctx, transport } = await makeOrder(); const [p, s, z] = await Promise.all([addCatalog('product'), addCatalog('shade'), addCatalog('pack_size')]);
  const { error: configurationError } = await adminClient().from('catalog').update({ variants: [{ quality: null, shades: [s.name], packSizes: [z.name] }] }).eq('id', p.id);
  if (configurationError) throw configurationError;
  for (const quantity of [0, 1.5, 100001]) {
    const { error } = await ctx.db.rpc('create_order', { p_delivery_type: 'transport', p_transport_id: transport.id, p_delivery_address: testDeliveryAddress, p_remark: '', p_items: [{ product: p.name, shade: s.name, packSize: z.name, quantity }] }); expect(error?.message).toContain('invalid_quantity');
  }
  expect((await orderSummary(ctx)).total).toBe(1);
});
test('products without admin-selected options are unavailable through the service and direct order RPC', async () => {
  const { ctx, orderId, transport } = await makeOrder();
  const product = await addCatalog('product');
  const first = (await getOrder(ctx, orderId)).items[0];
  const items = [{ ...first, product: product.name }];
  await expect(createOrder(ctx, { deliveryType: 'transport', transportId: transport.id, deliveryAddress: testDeliveryAddress, items })).rejects.toMatchObject({ code: 'item_unavailable' });
  const { error } = await ctx.db.rpc('create_order', { p_delivery_type: 'transport', p_transport_id: transport.id, p_delivery_address: testDeliveryAddress, p_remark: '', p_items: items });
  expect(error?.message).toContain('item_unavailable');
  expect((await orderSummary(ctx)).total).toBe(1);
});
test('summary uses IST month boundaries', async () => {
  const { ctx, orderId } = await makeOrder();
  await adminClient().from('orders').update({ created_at: '2026-11-30T18:45:00Z' }).eq('order_id', orderId);
  expect((await orderSummary(ctx, new Date('2026-12-01T00:00:00Z'))).thisMonth).toBe(1);
  expect((await orderSummary(ctx, new Date('2026-11-15T00:00:00Z'))).thisMonth).toBe(0);
});
test('admin search supports punctuation in names and preserves filters', async () => {
  const { ctx, orderId } = await makeOrder(); const a = await admin();
  await updateUser(a, ctx.user.id, { fullName: "Ramesh O'Brien" });
  expect((await listOrders(a, { search: "O'Brien", placedBy: ctx.user.id })).orders.map(o => o.orderId)).toContain(orderId);
  expect((await listOrders(ctx, { search: '%' })).total).toBe(0);
});
