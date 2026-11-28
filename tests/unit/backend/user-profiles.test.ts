import { afterEach, expect, test, vi } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import type { Database, UserRow } from '@backend/db/database.types';
import type { Ctx } from '@backend/http/context';
import type { Role } from '@shared/types';

vi.mock('@backend/db/adminClient', () => ({ adminClient: vi.fn() }));
vi.mock('@backend/auth/session', async importOriginal => ({ ...await importOriginal<typeof import('@backend/auth/session')>(), loadSession: vi.fn() }));
import { adminClient } from '@backend/db/adminClient';
import { loadSession } from '@backend/auth/session';
import { createUser, listUsers, updateUser } from '@backend/users/users.service';
import { GET } from '../../../src/app/api/users/route';
import { PATCH } from '../../../src/app/api/users/[id]/route';

const id = (number: number) => `10000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const row: UserRow = {
  id: id(1), full_name: 'Salesperson', email: 'sales@example.com', role: 'salesman', details: 'Preserved legacy details',
  created_at: '2026-11-28T00:00:00Z', deleted_at: null, push_devices: [], notifications_seen_at: '2026-11-28T00:00:00Z',
  company_name: null, gst_number: null, mobile_number: null, address: null, employee_code: null, joining_date: null, is_active: true,
};
type Failure = { code: string; message: string };
function setup({ role = 'admin', active = true, seed = row, listing = [row], assigned = [id(2)] }: { role?: Role; active?: boolean; seed?: UserRow; listing?: UserRow[]; assigned?: string[] } = {}) {
  let saved = structuredClone(seed);
  let dealerIds = [...assigned];
  let saveFailure: Failure | undefined;
  let passwordFailure = false;
  let createFailure = false;
  const requests: { path: string; method: string; body: Record<string, unknown>; url: URL }[] = [];
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = init?.method ?? 'GET';
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    requests.push({ path: url.pathname, method, body, url });
    if (url.pathname === '/auth/v1/admin/users') return createFailure ? Response.json({ msg: 'Rejected', code: 'invalid' }, { status: 400 }) : Response.json({ id: id(50), email: body.email });
    if (url.pathname.startsWith('/auth/v1/admin/users/')) {
      if (passwordFailure && body.password) return Response.json({ msg: 'Rejected password', code: 'invalid' }, { status: 400 });
      return Response.json({ id: saved.id, email: body.email ?? saved.email });
    }
    if (url.pathname.endsWith('/rpc/save_managed_user')) {
      if (saveFailure) return Response.json(saveFailure, { status: 400 });
      saved = { ...saved, id: body.p_user_id, ...body.p_profile };
      if (body.p_dealer_ids !== null) dealerIds = body.p_dealer_ids;
      return Response.json(saved);
    }
    if (url.pathname.endsWith('/salesperson_dealers')) {
      const offset = Number(url.searchParams.get('offset') ?? 0);
      const limit = Number(url.searchParams.get('limit') ?? 1000);
      return Response.json(dealerIds.slice(offset, offset + limit).map(dealer_id => ({ salesperson_id: saved.id, dealer_id })));
    }
    if (url.pathname.endsWith('/orders')) return new Response(null, { headers: { 'content-range': '0-0/3' } });
    if (url.pathname.endsWith('/users')) {
      if (url.searchParams.get('email')) return Response.json([]);
      if (url.searchParams.get('id') === `eq.${id(99)}`) return Response.json([{ ...row, id: id(99), role, is_active: active }]);
      if (url.searchParams.get('id')) return Response.json([saved]);
      const offset = Number(url.searchParams.get('offset') ?? 0);
      const limit = Number(url.searchParams.get('limit') ?? 1000);
      return Response.json(listing.slice(offset, offset + limit));
    }
    throw new Error(`Unexpected request ${url.pathname}`);
  });
  const db = createClient<Database>('http://profiles.unit.test', 'unit-test-key', { global: { fetch }, auth: { persistSession: false, autoRefreshToken: false } });
  vi.mocked(adminClient).mockReturnValue(db);
  const ctx: Ctx = { db, user: { id: id(99), fullName: 'Admin', email: 'admin@example.com', role, details: null } };
  vi.mocked(loadSession).mockResolvedValue(ctx);
  return { ctx, requests, state: () => ({ saved, dealerIds }), failSave: (failure: Failure) => { saveFailure = failure; }, failPassword: () => { passwordFailure = true; }, failCreate: () => { createFailure = true; } };
}
afterEach(() => { vi.clearAllMocks(); vi.unstubAllEnvs(); });
const input = { fullName: 'Salesperson', email: 'sales@example.com', role: 'salesman', password: 'password1' };

test('account creation saves profile and multiple assignments in one transaction, active by default', async () => {
  const store = setup();
  const user = await createUser(store.ctx, { ...input, employeeCode: ' EMP1 ', joiningDate: '2026-11-28', assignedDealerIds: [id(2), id(3)] });
  expect(user).toMatchObject({ isActive: true, employeeCode: 'EMP1', joiningDate: '2026-11-28', assignedDealerIds: [id(2), id(3)], orderCount: 0 });
  const saves = store.requests.filter(request => request.path.endsWith('/rpc/save_managed_user'));
  expect(saves).toHaveLength(1);
  expect(saves[0].body).toEqual({ p_user_id: id(50), p_profile: { full_name: 'Salesperson', email: 'sales@example.com', role: 'salesman', employee_code: 'EMP1', joining_date: '2026-11-28', is_active: true }, p_dealer_ids: [id(2), id(3)] });
  expect(JSON.stringify(saves)).not.toContain('password1');
});

test('failed assignment validation cleans up newly created authentication account', async () => {
  const store = setup();
  store.failSave({ code: '22023', message: 'invalid_dealer_assignment' });
  await expect(createUser(store.ctx, { ...input, assignedDealerIds: [id(3)] })).rejects.toMatchObject({ status: 400, fields: { assignedDealerIds: expect.any(String) } });
  expect(store.requests.some(request => request.method === 'DELETE' && request.path === `/auth/v1/admin/users/${id(50)}`)).toBe(true);
  expect(store.state().dealerIds).toEqual([id(2)]);
});

test('profile updates atomically replace assignments while keeping omitted legacy details', async () => {
  const store = setup();
  const user = await updateUser(store.ctx, row.id, { fullName: 'Changed', assignedDealerIds: [id(3), id(4)], isActive: false });
  expect(user).toMatchObject({ fullName: 'Changed', isActive: false, assignedDealerIds: [id(3), id(4)], details: row.details, orderCount: 3 });
  expect(store.requests.find(request => request.path.endsWith('/rpc/save_managed_user'))?.body).toEqual({ p_user_id: row.id, p_profile: { full_name: 'Changed', is_active: false }, p_dealer_ids: [id(3), id(4)] });
  expect(store.requests.some(request => request.path.startsWith('/auth/'))).toBe(false);
});

test('a status-only change preserves assignments and can reactivate without an Auth ban', async () => {
  const store = setup({ seed: { ...row, is_active: false } });
  const user = await updateUser(store.ctx, row.id, { isActive: true });
  expect(user).toMatchObject({ isActive: true, assignedDealerIds: [id(2)] });
  expect(store.requests.find(request => request.path.endsWith('/rpc/save_managed_user'))?.body).toMatchObject({ p_profile: { is_active: true }, p_dealer_ids: null });
  expect(store.requests.some(request => request.path.startsWith('/auth/'))).toBe(false);
});

test('a failed profile transaction restores a changed authentication email and leaves password unchanged', async () => {
  const store = setup();
  store.failSave({ code: '22023', message: 'invalid_dealer_assignment' });
  await expect(updateUser(store.ctx, row.id, { email: 'new@example.com', password: 'newpassword1', assignedDealerIds: [id(3)] })).rejects.toMatchObject({ status: 400 });
  expect(store.requests.filter(request => request.path.startsWith('/auth/')).map(request => request.body)).toEqual([
    { email: 'new@example.com', email_confirm: true }, { email: row.email, email_confirm: true },
  ]);
  expect(store.state()).toEqual({ saved: row, dealerIds: [id(2)] });
});

test('password failure explicitly reports that the profile and assignments were saved', async () => {
  const store = setup();
  store.failPassword();
  await expect(updateUser(store.ctx, row.id, { fullName: 'Saved name', assignedDealerIds: [], password: 'newpassword1' }))
    .rejects.toMatchObject({ code: 'password_update_failed', status: 400, message: expect.stringMatching(/^Profile saved, but the password/) });
  expect(store.state()).toMatchObject({ saved: { full_name: 'Saved name' }, dealerIds: [] });
  const paths = store.requests.map(request => request.path);
  expect(paths.indexOf('/rest/v1/rpc/save_managed_user')).toBeLessThan(paths.indexOf(`/auth/v1/admin/users/${row.id}`));
});

test.each(['dealer', 'salesman'] as const)('%s sessions cannot manage profiles or assignments', async role => {
  const store = setup({ role });
  await expect(createUser(store.ctx, input)).rejects.toMatchObject({ status: 403 });
  await expect(updateUser(store.ctx, row.id, { isActive: false })).rejects.toMatchObject({ status: 403 });
  expect(store.requests).toHaveLength(0);
});

test('inactive admin sessions and mismatched profile fields cannot write accounts', async () => {
  const inactive = setup({ active: false });
  await expect(updateUser(inactive.ctx, row.id, { isActive: true })).rejects.toMatchObject({ code: 'account_inactive', status: 403 });
  expect(inactive.requests.some(request => request.path.startsWith('/auth/') || request.path.includes('/rpc/'))).toBe(false);
  const dealer = setup({ seed: { ...row, role: 'dealer' } });
  await expect(updateUser(dealer.ctx, row.id, { assignedDealerIds: [id(2)] })).rejects.toMatchObject({ status: 400 });
  expect(dealer.requests.some(request => request.path.includes('/rpc/'))).toBe(false);
});

test('listing reads every dealer beyond the first API page and keeps account status', async () => {
  const listing = Array.from({ length: 1001 }, (_, index) => ({ ...row, id: id(index + 100), role: 'dealer' as const, full_name: `Dealer ${index}`, is_active: index !== 1000 }));
  const store = setup({ listing });
  const users = await listUsers(store.ctx, { role: 'dealer' });
  expect(users).toHaveLength(1001);
  expect(users.at(-1)).toMatchObject({ id: id(1100), isActive: false });
  const pages = store.requests.filter(request => request.path.endsWith('/users') && !request.url.searchParams.get('id'));
  expect(pages.map(request => request.url.searchParams.get('offset'))).toEqual(['0', '1000']);
  expect(pages.every(request => request.url.searchParams.get('order') === 'full_name.asc,id.asc')).toBe(true);
  expect(pages.every(request => !request.url.searchParams.has('is_active'))).toBe(true);
});

test('listing reads assignments beyond the first page and supports an explicit inactive filter', async () => {
  const assigned = Array.from({ length: 1001 }, (_, index) => id(index + 100));
  const store = setup({ assigned });
  const users = await listUsers(store.ctx, { role: 'salesman', status: 'inactive' });
  expect(users[0].assignedDealerIds).toEqual(assigned);
  const query = store.requests.find(request => request.url.searchParams.has('role'))?.url.searchParams;
  expect(query?.get('is_active')).toBe('eq.false');
  expect(store.requests.filter(request => request.path.endsWith('/salesperson_dealers')).map(request => request.url.searchParams.get('offset'))).toEqual(['0', '1000']);
});

test('user routes reject invalid status and return nested address errors before any save', async () => {
  const store = setup();
  expect((await GET(new Request('http://localhost:3000/api/users?status=wrong'), { params: Promise.resolve({}) })).status).toBe(400);
  vi.stubEnv('APP_BASE_URL', 'http://localhost:3000');
  const response = await PATCH(new Request(`http://localhost:3000/api/users/${row.id}`, { method: 'PATCH', headers: { origin: 'http://localhost:3000', 'content-type': 'application/json' }, body: JSON.stringify({ address: { line1: '12 Road', line2: '', pincode: '', city: '', state: '', country: 'IN' } }) }), { params: Promise.resolve({ id: row.id }) });
  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({ error: { code: 'invalid_input', fields: { 'address.pincode': expect.any(String), 'address.city': expect.any(String), 'address.state': expect.any(String) } } });
  expect(store.requests.some(request => request.path.includes('/rpc/'))).toBe(false);
});

test('Auth creation failures do not create a profile or assignment', async () => {
  const store = setup();
  store.failCreate();
  await expect(createUser(store.ctx, input)).rejects.toMatchObject({ status: 400 });
  expect(store.requests.some(request => request.path.includes('/rpc/'))).toBe(false);
});
