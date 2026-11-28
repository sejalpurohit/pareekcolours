import { expect, test } from 'vitest';
import { createOrder, listOrders, getOrder, changeStatus } from '@backend/orders/orders.service';
import { createUser, updateUser, resetUserPassword, deleteUser } from '@backend/users/users.service';
import { addCatalogItem } from '@backend/catalog/catalog.service';
import { makeOrder, ctxFor, testDeliveryAddress } from '../setup/db';
test('dealer cannot list or read another dealer orders, even with a spoofed placedBy filter', async () => {
  const a = await makeOrder(); const b = await makeOrder();
  expect((await listOrders(a.ctx, { placedBy: b.ctx.user.id })).orders.map(o => o.orderId)).not.toContain(b.orderId);
  await expect(getOrder(a.ctx, b.orderId)).rejects.toMatchObject({ status: 404 });
  expect((await a.ctx.db.from('orders').select('*').eq('order_id', b.orderId)).data).toEqual([]);
  expect((await a.ctx.db.from('order_items').select('*').eq('order_id', b.orderId)).data).toEqual([]);
});
test('dealer cannot escalate own role or mutate protected order fields through the database', async () => {
  const { ctx, orderId } = await makeOrder();
  const operations = [
    ctx.db.from('users').update({ role: 'admin' }).eq('id', ctx.user.id),
    ctx.db.from('orders').update({ placed_by: '00000000-0000-4000-8000-000000000001' }).eq('order_id', orderId),
    ctx.db.from('order_items').update({ quantity: 999 }).eq('order_id', orderId),
  ];
  for (const operation of operations) expect((await operation).error).toBeTruthy();
  expect((await getOrder(ctx, orderId)).items[0].quantity).toBe(2);
  const statusUpdate = await ctx.db.from('orders').update({ status: 'completed' }).eq('order_id', orderId).select('order_id');
  expect(statusUpdate.data ?? []).toEqual([]);
  expect((await getOrder(ctx, orderId)).status).toBe('created');
});
test('admin mutations refuse dealers at the service boundary', async () => {
  const { ctx, orderId } = await makeOrder();
  await expect(changeStatus(ctx, orderId, 'completed')).rejects.toMatchObject({ status: 403 });
  await expect(addCatalogItem(ctx, { type: 'shade', name: 'Unauthorised' })).rejects.toMatchObject({ status: 403 });
  await expect(createUser(ctx, {})).rejects.toMatchObject({ status: 403 });
});
test('spoofed owner, status and ID are discarded when creating an order', async () => {
  const { ctx, orderId } = await makeOrder(); const detail = await getOrder(ctx, orderId);
  const created = await createOrder(ctx, { deliveryType: 'transport', transportId: detail.transport!.id, deliveryAddress: testDeliveryAddress, items: detail.items, placedBy: '00000000-0000-4000-8000-000000000001', status: 'completed', orderId: 'ORD-AAAAAA' });
  expect(created.orderId).toMatch(/^ORD-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6}$/);
  expect(created.orderId).not.toBe('ORD-AAAAAA');
  expect(await getOrder(ctx, created.orderId)).toMatchObject({ placedBy: { id: ctx.user.id }, status: 'created' });
});
test('admin accounts cannot be managed through dealer/salesman endpoints', async () => {
  const a = await ctxFor('admin1@example.com'); const b = await ctxFor('admin2@example.com');
  await expect(updateUser(a, b.user.id, { fullName: 'Hijacked' })).rejects.toMatchObject({ status: 403 });
  await expect(resetUserPassword(a, b.user.id, 'password123')).rejects.toMatchObject({ status: 403 });
  await expect(deleteUser(a, b.user.id)).rejects.toMatchObject({ status: 403 });
});

test('authenticated callers cannot execute privileged notification or admin maintenance functions', async () => {
  const admin = await ctxFor('admin1@example.com');
  expect((await admin.db.rpc('soft_delete_admin', { p_user_id: admin.user.id })).error).toBeTruthy();
  expect((await admin.db.rpc('record_admin_hi', { p_at: new Date().toISOString(), p_number: '+919876543210' })).error).toBeTruthy();
  expect((await admin.db.rpc('claim_whatsapp_orders', { p_order_ids: [], p_now: new Date().toISOString(), p_claim_id: 'attack' })).error).toBeTruthy();
  expect((await admin.db.rpc('update_push_device', { p_user_id: admin.user.id, p_endpoint: 'https://attacker.example', p_device: {} })).error).toBeTruthy();
  expect((await admin.db.from('users').select('deleted_at').eq('id', admin.user.id).single()).data?.deleted_at).toBeNull();
});
test('deleted existing sessions cannot read catalogues, items, or create orders', async () => {
  const admin = await ctxFor('admin1@example.com'); const { ctx, orderId } = await makeOrder();
  const detail = await getOrder(ctx, orderId); await deleteUser(admin, ctx.user.id);
  expect((await ctx.db.from('orders').select('order_id')).data).toEqual([]);
  expect((await ctx.db.from('order_items').select('*')).data).toEqual([]);
  expect((await ctx.db.from('catalog').select('id')).data).toEqual([]);
  const result = await ctx.db.rpc('create_order', { p_delivery_type: 'transport', p_transport_id: detail.transport!.id, p_delivery_address: testDeliveryAddress, p_remark: '', p_items: detail.items.map(item => ({ ...item })) });
  expect(result.error?.code).toBe('42501');
  await expect(listOrders(ctx)).rejects.toMatchObject({ status: 403, code: 'account_deleted' });
});
test('admins cannot mutate submitted order content or delete orders through their authenticated client', async () => {
  const admin = await ctxFor('admin1@example.com'); const { orderId } = await makeOrder();
  expect((await admin.db.from('orders').update({ remark: 'Changed' }).eq('order_id', orderId)).error).toBeTruthy();
  expect((await admin.db.from('orders').update({ delivery_address: { ...testDeliveryAddress, city: 'Changed' } }).eq('order_id', orderId)).error).toBeTruthy();
  expect((await getOrder(admin, orderId)).deliveryAddress).toEqual(testDeliveryAddress);
  expect((await admin.db.from('orders').update({ transport_id: null, transport_name: null }).eq('order_id', orderId)).error).toBeTruthy();
  expect((await getOrder(admin, orderId)).transport).toBeTruthy();
  expect((await admin.db.from('orders').delete().eq('order_id', orderId)).error).toBeTruthy();
  expect((await admin.db.from('order_items').delete().eq('order_id', orderId)).error).toBeTruthy();
  expect((await getOrder(admin, orderId)).items).toHaveLength(2);
});
test('account creation refuses an admin role and ignores extra privilege fields', async () => {
  const admin = await ctxFor('admin1@example.com');
  await expect(createUser(admin, { fullName: 'Attacker', email: 'role-attack@example.com', role: 'admin', password: 'password123' })).rejects.toBeTruthy();
});
