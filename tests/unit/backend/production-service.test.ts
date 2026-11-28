import { expect, test, vi } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@backend/db/database.types';
import type { Ctx } from '@backend/http/context';
import type { ProductionData } from '@shared/api-types';
import type { Role } from '@shared/types';
import { getProductionData } from '@backend/production/production.service';
import { ORDER_STATUSES } from '@shared/order-status';

const report: ProductionData = { summary: { orderCount: 1, productCount: 1, totalPacks: 5, groupCount: 1, accountCount: 1 }, rows: [{
  product: 'Paint', quality: 'Premium', shade: null, packSize: '20ltr Drum & Paste', packs: 5, orderCount: 1, accountCount: 1,
  orders: [{ orderId: 'ORD-234567', createdAt: '2026-11-28T04:30:00Z', status: 'confirmed', placedBy: { id: 'dealer-id', fullName: 'Dealer', role: 'dealer' }, packs: 5 }],
}] };

function context(role: Role = 'admin', deleted = false, rpcError?: { code: string; message: string }) {
  const requests: { url: URL; body: Record<string, unknown> | undefined }[] = [];
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    requests.push({ url, body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined });
    const rpc = url.pathname.endsWith('/rpc/production_data');
    return new Response(JSON.stringify(rpc ? rpcError ?? report : { role, is_active: true, deleted_at: deleted ? '2026-11-28T00:00:00Z' : null }), { status: rpc && rpcError ? 400 : 200, headers: { 'Content-Type': 'application/json' } });
  });
  const db = createClient<Database>('http://127.0.0.1:54321', 'unit-test-key', { global: { fetch }, auth: { persistSession: false, autoRefreshToken: false } });
  const ctx: Ctx = { db, user: { id: `${role}-id`, email: 'user@example.test', fullName: 'User', role, details: null } };
  return { ctx, requests, fetch };
}

test('production calls one aggregate RPC with pending defaults and returns its consolidated response', async () => {
  const { ctx, requests } = context();
  await expect(getProductionData(ctx)).resolves.toEqual(report);
  expect(requests.map(request => request.url.pathname)).toEqual(['/rest/v1/users', '/rest/v1/rpc/production_data']);
  expect(requests[1].body).toEqual({ p_product: null, p_quality: null, p_no_quality: false, p_statuses: ['created', 'confirmed', 'in_production'], p_from: null, p_to_exclusive: null, p_search: null });
});

test('production passes exact item filters, literal search and inclusive IST date bounds to the same RPC', async () => {
  const { ctx, requests } = context();
  await getProductionData(ctx, { product: ' Paint ', quality: ' Premium ', status: 'confirmed', from: '2026-11-28', to: '2026-11-28', search: '%_+, (Dealer)' });
  expect(requests[1].body).toEqual({ p_product: 'Paint', p_quality: 'Premium', p_no_quality: false, p_statuses: ['confirmed'], p_from: '2026-11-27T18:30:00.000Z', p_to_exclusive: '2026-11-28T18:30:00.000Z', p_search: '%_+, (Dealer)' });
});

test('production keeps null-quality choice distinct from named quality and all-status scope explicit', async () => {
  const { ctx, requests } = context();
  await getProductionData(ctx, { product: 'Thinner', noQuality: 'true', status: 'all' });
  expect(requests[1].body).toMatchObject({ p_product: 'Thinner', p_quality: null, p_no_quality: true, p_statuses: ORDER_STATUSES });
});

test.each(['dealer', 'salesman'] as const)('%s cannot obtain production data', async role => {
  const { ctx, fetch } = context(role);
  await expect(getProductionData(ctx)).rejects.toMatchObject({ status: 403 });
  expect(fetch).not.toHaveBeenCalled();
});

test('deleted admins and invalid input never reach the production RPC', async () => {
  const deleted = context('admin', true);
  await expect(getProductionData(deleted.ctx)).rejects.toMatchObject({ status: 403, code: 'account_deleted' });
  expect(deleted.requests).toHaveLength(1);
  const active = context();
  await expect(getProductionData(active.ctx, { quality: 'Premium' })).rejects.toThrow();
  expect(active.requests).toHaveLength(1);
});

test('production preserves database access errors instead of presenting false empty requirements', async () => {
  const { ctx } = context('admin', false, { code: '42501', message: 'forbidden' });
  await expect(getProductionData(ctx)).rejects.toMatchObject({ status: 403 });
});
