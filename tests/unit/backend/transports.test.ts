import { afterEach, expect, test, vi } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import type { Database, TransportRow } from '@backend/db/database.types';
import type { Ctx } from '@backend/http/context';
import type { Role } from '@shared/types';

vi.mock('@backend/auth/session', async importOriginal => ({ ...await importOriginal<typeof import('@backend/auth/session')>(), loadSession: vi.fn() }));
import { loadSession } from '@backend/auth/session';
import { createTransport, deleteTransport, listTransports, updateTransport } from '@backend/transports/transports.service';
import { GET, POST } from '../../../src/app/api/transports/route';
import { PATCH, DELETE } from '../../../src/app/api/transports/[id]/route';

const id = (number: number) => `10000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
let clientIndex = 0;
const row: TransportRow = { id: id(1), name: 'Roadways', contact_person: 'Ramesh', phone: '9876543210', is_active: true, created_at: '2026-11-28T00:00:00Z', deleted_at: null };
function setup({ role = 'admin', active = true, listing = [row] }: { role?: Role; active?: boolean; listing?: TransportRow[] } = {}) {
  const rows = structuredClone(listing);
  let failure: { code: string; message: string } | undefined;
  const requests: { path: string; method: string; body: Record<string, unknown>; url: URL }[] = [];
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = init?.method ?? 'GET';
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    requests.push({ path: url.pathname, method, body, url });
    if (url.pathname.endsWith('/users')) return Response.json([{ role, is_active: active, deleted_at: null }]);
    if (!url.pathname.endsWith('/transports')) throw new Error(`Unexpected path ${url.pathname}`);
    if (failure && method !== 'GET') return Response.json(failure, { status: 400 });
    if (method === 'POST') {
      const saved = { ...row, id: id(2), ...body };
      rows.push(saved);
      return Response.json(saved);
    }
    if (method === 'PATCH') {
      const selected = rows.find(item => `eq.${item.id}` === url.searchParams.get('id') && !item.deleted_at);
      if (!selected) return Response.json([]);
      Object.assign(selected, body);
      return Response.json([selected]);
    }
    const offset = Number(url.searchParams.get('offset') ?? 0);
    const limit = Number(url.searchParams.get('limit') ?? 1000);
    let matching = rows.filter(item => !item.deleted_at);
    if (url.searchParams.has('is_active')) matching = matching.filter(item => item.is_active === (url.searchParams.get('is_active') === 'eq.true'));
    return Response.json(matching.slice(offset, offset + limit));
  });
  const db = createClient<Database>('http://transports.unit.test', 'unit-test-key', { global: { fetch }, auth: { persistSession: false, autoRefreshToken: false, storageKey: `transports-unit-${clientIndex++}` } });
  const ctx: Ctx = { db, user: { id: id(99), fullName: 'Admin', email: 'admin@example.com', role, details: null } };
  vi.mocked(loadSession).mockResolvedValue(ctx);
  return { ctx, requests, state: () => rows, fail: (error: { code: string; message: string }) => { failure = error; } };
}
afterEach(() => { vi.clearAllMocks(); vi.unstubAllEnvs(); });
const mutations = (store: ReturnType<typeof setup>) => store.requests.filter(request => request.path.endsWith('/transports') && request.method !== 'GET');
const rc = () => ({ params: Promise.resolve({ id: row.id }) });
function request(method: string, input?: unknown, path = '/api/transports') {
  return new Request(`http://localhost:3000${path}`, { method, headers: { origin: 'http://localhost:3000', 'content-type': 'application/json' }, ...(input !== undefined ? { body: JSON.stringify(input) } : {}) });
}

test('admin creates active transport and receives the shared camel-case profile', async () => {
  const store = setup();
  const result = await createTransport(store.ctx, { name: ' Shree   Roadways ', contactPerson: ' Suresh ', phone: '9999999999' });
  expect(result).toEqual({ id: id(2), name: 'Shree Roadways', contactPerson: 'Suresh', phone: '9999999999', isActive: true, createdAt: row.created_at, deletedAt: null });
  expect(mutations(store)[0].body).toEqual({ name: 'Shree Roadways', contact_person: 'Suresh', phone: '9999999999', is_active: true });
});

test('partial edits clear optional data and deactivate/reactivate without replacing other fields', async () => {
  const store = setup();
  const inactive = await updateTransport(store.ctx, row.id, { phone: '', contactPerson: null, isActive: false, deletedAt: 'spoof' });
  expect(inactive).toMatchObject({ name: row.name, phone: null, contactPerson: null, isActive: false });
  expect(mutations(store)[0].body).toEqual({ phone: null, contact_person: null, is_active: false });
  expect((await updateTransport(store.ctx, row.id, { isActive: true })).isActive).toBe(true);
});

test('soft deletion hides a transport and prevents subsequent edits', async () => {
  const store = setup();
  await deleteTransport(store.ctx, row.id);
  expect(store.state()[0]).toMatchObject({ ...row, deleted_at: expect.any(String) });
  expect(await listTransports(store.ctx)).toEqual([]);
  await expect(updateTransport(store.ctx, row.id, { name: 'Restored' })).rejects.toMatchObject({ status: 404 });
  expect(mutations(store).every(item => item.method === 'PATCH')).toBe(true);
});

test('duplicate names return a useful conflict and invalid data never reaches persistence', async () => {
  const store = setup();
  store.fail({ code: '23505', message: 'Unique transport name' });
  await expect(createTransport(store.ctx, { name: row.name })).rejects.toMatchObject({ status: 409, code: 'transport_name_taken' });
  await expect(updateTransport(store.ctx, row.id, { name: ' ' })).rejects.toMatchObject({ name: 'ZodError' });
  await expect(updateTransport(store.ctx, 'invalid-id', { name: 'Good name' })).rejects.toMatchObject({ name: 'ZodError' });
  expect(mutations(store)).toHaveLength(1);
});

test('listing reads all pages with deterministic ordering and preserves inactive transports', async () => {
  const listing = Array.from({ length: 1001 }, (_, index) => ({ ...row, id: id(index + 100), name: `Roadways ${index}`, is_active: index !== 1000 }));
  const store = setup({ listing });
  const results = await listTransports(store.ctx);
  expect(results).toHaveLength(1001);
  expect(results.at(-1)).toMatchObject({ id: id(1100), isActive: false });
  const pages = store.requests.filter(item => item.path.endsWith('/transports'));
  expect(pages.map(item => item.url.searchParams.get('offset'))).toEqual(['0', '1000']);
  expect(pages.every(item => item.url.searchParams.get('order') === 'name.asc,id.asc')).toBe(true);
  expect(pages.every(item => item.url.searchParams.get('deleted_at') === 'is.null')).toBe(true);
});

test('status and literal search filter the whole directory including contact person and phone', async () => {
  const store = setup({ listing: [row, { ...row, id: id(2), name: 'Inactive %_ Transport', contact_person: 'Suresh', phone: '9999999999', is_active: false }] });
  expect((await listTransports(store.ctx, { status: 'inactive', search: '%_' })).map(item => item.id)).toEqual([id(2)]);
  expect((await listTransports(store.ctx, { search: 'suresh' })).map(item => item.id)).toEqual([id(2)]);
  expect((await listTransports(store.ctx, { search: '9876543210' })).map(item => item.id)).toEqual([row.id]);
  const query = store.requests.find(item => item.path.endsWith('/transports'))?.url.searchParams;
  expect(query?.get('is_active')).toBe('eq.false');
  expect(query?.has('or')).toBe(false);
});

test.each(['dealer', 'salesman'] as const)('%s cannot read or change transports', async role => {
  const store = setup({ role });
  await expect(listTransports(store.ctx)).rejects.toMatchObject({ status: 403 });
  await expect(createTransport(store.ctx, { name: 'Unauthorized' })).rejects.toMatchObject({ status: 403 });
  await expect(updateTransport(store.ctx, row.id, { isActive: false })).rejects.toMatchObject({ status: 403 });
  await expect(deleteTransport(store.ctx, row.id)).rejects.toMatchObject({ status: 403 });
  expect(store.requests).toHaveLength(0);
});

test('a stale inactive admin session cannot access the directory', async () => {
  const store = setup({ active: false });
  await expect(listTransports(store.ctx)).rejects.toMatchObject({ status: 403, code: 'account_inactive' });
  expect(store.requests.some(item => item.path.endsWith('/transports'))).toBe(false);
});

test('transport routes create, update, list and delete private records', async () => {
  setup();
  vi.stubEnv('APP_BASE_URL', 'http://localhost:3000');
  const created = await POST(request('POST', { name: 'New Transport' }), { params: Promise.resolve({}) });
  expect(created.status).toBe(201);
  expect(await created.json()).toMatchObject({ transport: { name: 'New Transport', isActive: true } });
  const updated = await PATCH(request('PATCH', { isActive: false }, `/api/transports/${row.id}`), rc());
  expect(updated.status).toBe(200);
  expect(await updated.json()).toMatchObject({ transport: { id: row.id, isActive: false } });
  const listing = await GET(request('GET'), { params: Promise.resolve({}) });
  expect(listing.status).toBe(200);
  expect((await listing.json()).transports).toHaveLength(2);
  const deleted = await DELETE(request('DELETE', undefined, `/api/transports/${row.id}`), rc());
  expect(deleted.status).toBe(204);
  for (const response of [created, updated, listing, deleted]) expect(response.headers.get('cache-control')).toBe('no-store');
});

test('transport routes reject anonymous users, non-admin users and untrusted mutations', async () => {
  const store = setup();
  vi.mocked(loadSession).mockResolvedValue(null);
  expect((await GET(request('GET'), { params: Promise.resolve({}) })).status).toBe(401);
  vi.mocked(loadSession).mockResolvedValue({ ...store.ctx, user: { ...store.ctx.user, role: 'dealer' } });
  expect((await GET(request('GET'), { params: Promise.resolve({}) })).status).toBe(403);
  vi.mocked(loadSession).mockResolvedValue(store.ctx);
  vi.stubEnv('APP_BASE_URL', 'http://localhost:3000');
  const untrusted = new Request('http://localhost:3000/api/transports', { method: 'POST', body: JSON.stringify({ name: 'Untrusted' }), headers: { origin: 'https://untrusted.example' } });
  expect((await POST(untrusted, { params: Promise.resolve({}) })).status).toBe(403);
  expect(store.requests).toHaveLength(0);
});

test('transport routes return field errors and reject unknown filters without touching the directory', async () => {
  const store = setup();
  vi.stubEnv('APP_BASE_URL', 'http://localhost:3000');
  const invalid = await POST(request('POST', { name: '', phone: '123' }), { params: Promise.resolve({}) });
  expect(invalid.status).toBe(400);
  expect(await invalid.json()).toMatchObject({ error: { code: 'invalid_input', fields: { name: expect.any(String), phone: expect.any(String) } } });
  expect((await GET(request('GET', undefined, '/api/transports?status=deleted'), { params: Promise.resolve({}) })).status).toBe(400);
  expect(store.requests.some(item => item.path.endsWith('/transports'))).toBe(false);
});
