import { afterEach, expect, test, vi } from 'vitest';
import type { Ctx } from '@backend/http/context';

vi.mock('@backend/auth/session', () => ({ loadSession: vi.fn() }));
vi.mock('@backend/orders/orders.service', () => ({ listOrderProducts: vi.fn() }));
import { loadSession } from '@backend/auth/session';
import { listOrderProducts } from '@backend/orders/orders.service';
import { GET } from '../../../src/app/api/orders/products/route';

const context = (role: 'admin' | 'dealer' | 'salesman') => ({ db: {} as Ctx['db'], user: { id: 'user', fullName: 'User', email: 'user@example.test', role, details: null } });
const request = (query = '') => GET(new Request(`http://localhost:3000/api/orders/products${query}`), { params: Promise.resolve({}) });
afterEach(() => vi.clearAllMocks());

test('product filter options require a session', async () => {
  vi.mocked(loadSession).mockResolvedValue(null);
  expect((await request()).status).toBe(401);
  expect(listOrderProducts).not.toHaveBeenCalled();
});

test.each(['dealer', 'salesman'] as const)('product filter options reject %s at the API boundary', async role => {
  vi.mocked(loadSession).mockResolvedValue(context(role));
  expect((await request()).status).toBe(403);
  expect(listOrderProducts).not.toHaveBeenCalled();
});

test('admin product filter options are returned without caching private data', async () => {
  const ctx = context('admin');
  vi.mocked(loadSession).mockResolvedValue(ctx);
  vi.mocked(listOrderProducts).mockResolvedValue({ products: ['Old product name', 'Paint'] });
  const response = await request();
  expect(response.status).toBe(200);
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(await response.json()).toEqual({ products: ['Old product name', 'Paint'] });
  expect(listOrderProducts).toHaveBeenCalledExactlyOnceWith(ctx, undefined);
});


test('admin endpoint forwards selected product and preserves null quality choices', async () => {
  const ctx = context('admin');
  vi.mocked(loadSession).mockResolvedValue(ctx);
  vi.mocked(listOrderProducts).mockResolvedValue({ products: ['Aluminum Paint'], qualities: [null, 'Aluminum Paint Premium'] });
  const response = await request('?product=Aluminum+Paint');
  expect(await response.json()).toEqual({ products: ['Aluminum Paint'], qualities: [null, 'Aluminum Paint Premium'] });
  expect(listOrderProducts).toHaveBeenCalledExactlyOnceWith(ctx, 'Aluminum Paint');
});
