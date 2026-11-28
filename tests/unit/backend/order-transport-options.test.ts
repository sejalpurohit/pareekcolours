import { afterEach, expect, test, vi } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@backend/db/database.types';
import type { Ctx } from '@backend/http/context';
import type { Role } from '@shared/types';

vi.mock('@backend/auth/session', async importOriginal => ({ ...await importOriginal<typeof import('@backend/auth/session')>(), loadSession: vi.fn() }));
import { loadSession } from '@backend/auth/session';
import { listTransportOptions } from '@backend/transports/transports.service';
import { GET } from '../../../src/app/api/transports/options/route';
import { GET as getManagement } from '../../../src/app/api/transports/route';

const id = (number: number) => `40000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
let clientIndex = 0;
function setup({ role = 'dealer', active = true, deleted = false, count = 2 }: { role?: Role; active?: boolean; deleted?: boolean; count?: number } = {}) {
  const choices = Array.from({ length: count }, (_, index) => ({ id: id(index + 1), name: `Transport ${index + 1}`, contact_person: 'Must not be exposed', phone: '9876543210' }));
  const paths: string[] = [];
  const fetch = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    paths.push(url.pathname);
    if (url.pathname.endsWith('/rpc/order_transport_options')) return Response.json(choices);
    if (url.pathname.endsWith('/users')) return Response.json([{ role, is_active: active, deleted_at: deleted ? '2026-11-28T00:00:00Z' : null }]);
    throw new Error(`Unexpected request ${url.pathname}`);
  });
  const db = createClient<Database>('http://transport-options.unit.test', 'unit-test-key', { global: { fetch }, auth: { persistSession: false, autoRefreshToken: false, storageKey: `transport-options-${clientIndex++}` } });
  const ctx: Ctx = { db, user: { id: id(99), fullName: 'User', email: 'user@example.test', role, details: null } };
  vi.mocked(loadSession).mockResolvedValue(ctx);
  return { ctx, choices, paths };
}
const request = (handler = GET) => handler(new Request('http://localhost:3000/api/transports/options'), { params: Promise.resolve({}) });
afterEach(() => vi.clearAllMocks());

test.each(['dealer', 'salesman', 'admin'] as const)('active %s receives only transport identifiers and names', async role => {
  const store = setup({ role });
  expect(await listTransportOptions(store.ctx)).toEqual(store.choices.map(({ id, name }) => ({ id, name })));
  expect(store.paths).toEqual(['/rest/v1/users', '/rest/v1/rpc/order_transport_options']);
});

test('transport options retain choices above the REST row limit through one aggregate RPC', async () => {
  const store = setup({ count: 1001 });
  const result = await listTransportOptions(store.ctx);
  expect(result).toHaveLength(1001);
  expect(result.at(-1)).toEqual({ id: id(1001), name: 'Transport 1001' });
  expect(store.paths.filter(path => path.includes('/rpc/'))).toHaveLength(1);
});

test('an empty active transport directory returns an empty list', async () => {
  const store = setup({ count: 0 });
  expect(await listTransportOptions(store.ctx)).toEqual([]);
});

test.each([{ active: false, code: 'account_inactive' }, { deleted: true, code: 'account_deleted' }])('unavailable accounts cannot call the transport choices RPC: $code', async ({ code, ...profile }) => {
  const store = setup(profile);
  await expect(listTransportOptions(store.ctx)).rejects.toMatchObject({ status: 403, code });
  expect(store.paths).toEqual(['/rest/v1/users']);
});

test('the options API is private and does not grant dealers access to management records', async () => {
  const store = setup();
  const result = await request();
  expect(result.status).toBe(200);
  expect(result.headers.get('cache-control')).toBe('no-store');
  expect(await result.json()).toEqual({ transports: store.choices.map(({ id, name }) => ({ id, name })) });
  expect((await request(getManagement)).status).toBe(403);
  vi.mocked(loadSession).mockResolvedValue(null);
  expect((await request()).status).toBe(401);
});
