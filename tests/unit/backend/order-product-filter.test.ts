import { afterEach, expect, test, vi } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@backend/db/database.types';
import type { Ctx } from '@backend/http/context';
import type { Role } from '@shared/types';
import { orderListQuerySchema } from '@shared/schemas/order';
import { filteredOrderQuery, orderRows } from '@backend/models/orders.model';
import { listOrderProducts } from '@backend/orders/orders.service';

function context(role: Role = 'admin', profile?: { role: Role; deleted_at: string | null }) {
  const requests: { url: URL; init: RequestInit | undefined }[] = [];
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input)); requests.push({ url, init });
    const result = url.pathname.endsWith('/rpc/order_product_qualities') ? [null, 'Premium', 'Regular']
      : url.pathname.endsWith('/rpc/order_product_names') ? ['Deleted Paint', 'Paint']
      : url.pathname.endsWith('/users') ? (url.searchParams.get('select') === 'id' ? [{ id: 'person-id' }] : (profile ?? { role, is_active: true, deleted_at: null }))
      : [{ order_id: 'ORD-234567', placed_by: 'dealer-id' }];
    return new Response(JSON.stringify(result), { headers: { 'Content-Type': 'application/json', 'Content-Range': '20-20/21' } });
  });
  const db = createClient<Database>('http://127.0.0.1:54321', 'unit-test-key', { global: { fetch }, auth: { persistSession: false, autoRefreshToken: false } });
  const ctx: Ctx = { db, user: { id: `${role}-id`, email: 'user@example.test', fullName: 'User', role, details: null } };
  return { ctx, requests, fetch };
}

afterEach(() => vi.restoreAllMocks());

test('product query is optional and validates exact submitted product names', () => {
  expect(orderListQuerySchema.parse({ product: '' }).product).toBeUndefined();
  expect(orderListQuerySchema.parse({ product: null }).product).toBeUndefined();
  expect(orderListQuerySchema.parse({ product: '  PARCON IWC+  ' }).product).toBe('PARCON IWC+');
  expect(() => orderListQuerySchema.parse({ product: 'x'.repeat(101) })).toThrow();
  expect(() => orderListQuerySchema.parse({ product: '   ' })).toThrow();
});

test('product filter reaches PostgREST as an exact inner item filter before parent pagination/count', async () => {
  const { ctx, requests } = context();
  const product = 'Paint, (Special) + 100%';
  const result = await orderRows(ctx, orderListQuerySchema.parse({ product, status: 'in_production', placedBy: 'b7de7c28-bb2d-45cf-827f-7c1b938887e1', page: 2, pageSize: 20 }));
  expect(requests).toHaveLength(1);
  const { url, init } = requests[0];
  expect(url.pathname).toBe('/rest/v1/orders');
  expect(url.searchParams.get('select')).toBe('*,order_items!inner(product)');
  expect(url.searchParams.get('order_items.product')).toBe(`eq.${product}`);
  expect(url.searchParams.get('placed_by')).toBe('eq.b7de7c28-bb2d-45cf-827f-7c1b938887e1');
  expect(url.searchParams.get('status')).toBe('eq.in_production');
  expect(url.searchParams.get('offset')).toBe('20');
  expect(url.searchParams.get('limit')).toBe('20');
  expect(new Headers(init?.headers).get('prefer')).toContain('count=exact');
  expect(result.total).toBe(21);
});

test('no product keeps the existing unfiltered order selection', async () => {
  const { ctx, requests } = context();
  await orderRows(ctx, orderListQuerySchema.parse({}));
  expect(requests[0].url.searchParams.get('select')).toBe('*');
  expect(requests[0].url.searchParams.has('order_items.product')).toBe(false);
});

test.each(['dealer', 'salesman'] as const)('%s product query cannot override owner isolation', async role => {
  const { ctx, requests } = context(role);
  await orderRows(ctx, orderListQuerySchema.parse({ product: 'Deleted Paint', placedBy: 'b7de7c28-bb2d-45cf-827f-7c1b938887e1' }));
  expect(requests[0].url.searchParams.get('placed_by')).toBe(`eq.${role}-id`);
});

test('shared query keeps account-name search and stays unexecuted until export/list adds its range', async () => {
  const { ctx, requests } = context();
  const { query } = await filteredOrderQuery(ctx, { product: 'Paint', search: 'Ramesh', status: 'created', placedBy: undefined });
  expect(requests.map(r => r.url.pathname)).toEqual(['/rest/v1/users']);
  await query.gte('created_at', '2026-11-01T18:30:00Z').range(0, 499);
  const url = requests[1].url;
  expect(url.searchParams.get('or')).toBe('(order_id.ilike.Ramesh%,placed_by.in.(person-id))');
  expect(url.searchParams.get('created_at')).toBe('gte.2026-11-01T18:30:00Z');
  expect(url.searchParams.get('limit')).toBe('500');
});

test('admin dropdown reads distinct saved product names via the array RPC', async () => {
  const { ctx, requests } = context();
  await expect(listOrderProducts(ctx)).resolves.toEqual({ products: ['Deleted Paint', 'Paint'] });
  expect(requests.map(r => r.url.pathname)).toEqual(['/rest/v1/users', '/rest/v1/rpc/order_product_names']);
});

test.each(['dealer', 'salesman'] as const)('%s cannot list admin product filter options', async role => {
  const { ctx, fetch } = context(role);
  await expect(listOrderProducts(ctx)).rejects.toMatchObject({ status: 403 });
  expect(fetch).not.toHaveBeenCalled();
});

test('deleted admin cannot list product filter options', async () => {
  const { ctx, requests } = context('admin', { role: 'admin', deleted_at: '2026-11-28T12:00:00Z' });
  await expect(listOrderProducts(ctx)).rejects.toMatchObject({ status: 403, code: 'account_deleted' });
  expect(requests.map(r => r.url.pathname)).toEqual(['/rest/v1/users']);
});


test('quality filters require a product and named/no-quality selections are mutually exclusive', () => {
  expect(orderListQuerySchema.parse({ product: 'Aluminum Paint', quality: '  Aluminum Paint Premium  ' }).quality).toBe('Aluminum Paint Premium');
  expect(orderListQuerySchema.parse({ product: 'Paint', noQuality: 'true' }).noQuality).toBe('true');
  for (const input of [
    { quality: 'Premium' }, { noQuality: 'true' },
    { product: 'Paint', quality: 'Premium', noQuality: 'true' },
    { product: 'Paint', quality: ' ' }, { product: 'Paint', quality: 'x'.repeat(101) },
    { product: 'Paint', noQuality: 'false' }, { product: 'Paint', noQuality: true },
  ]) expect(orderListQuerySchema.safeParse(input).success).toBe(false);
});

test('product and quality predicates target the same inner item before count and pagination', async () => {
  const { ctx, requests } = context();
  await orderRows(ctx, orderListQuerySchema.parse({ product: 'Aluminum Paint', quality: 'Aluminum Paint Premium', page: 2 }));
  const url = requests[0].url;
  expect(url.searchParams.get('select')).toBe('*,order_items!inner(product)');
  expect(url.searchParams.get('order_items.product')).toBe('eq.Aluminum Paint');
  expect(url.searchParams.get('order_items.quality')).toBe('eq.Aluminum Paint Premium');
  expect(url.searchParams.get('offset')).toBe('20');
});

test('no-quality filtering uses SQL null on the same selected-product item', async () => {
  const { ctx, requests } = context();
  await orderRows(ctx, orderListQuerySchema.parse({ product: 'NC THINNER', noQuality: 'true' }));
  const url = requests[0].url;
  expect(url.searchParams.get('select')).toBe('*,order_items!inner(product)');
  expect(url.searchParams.get('order_items.product')).toBe('eq.NC THINNER');
  expect(url.searchParams.get('order_items.quality')).toBe('is.null');
});

test('a real quality named No quality remains an exact named filter', async () => {
  const { ctx, requests } = context();
  await orderRows(ctx, orderListQuerySchema.parse({ product: 'Paint', quality: 'No quality' }));
  expect(requests[0].url.searchParams.get('order_items.quality')).toBe('eq.No quality');
});

test('selected product returns dependent submitted quality names including actual null', async () => {
  const { ctx, requests } = context();
  await expect(listOrderProducts(ctx, '  Aluminum Paint  ')).resolves.toEqual({ products: ['Deleted Paint', 'Paint'], qualities: [null, 'Premium', 'Regular'] });
  const qualityRequest = requests.find(r => r.url.pathname.endsWith('/rpc/order_product_qualities'))!;
  expect(JSON.parse(qualityRequest.init?.body as string)).toEqual({ p_product: 'Aluminum Paint' });
});

test('invalid dependent-product requests fail validation without reading names or qualities', async () => {
  const { ctx, requests } = context();
  await expect(listOrderProducts(ctx, 'x'.repeat(101))).rejects.toThrow();
  expect(requests.map(r => r.url.pathname)).toEqual(['/rest/v1/users']);
});
