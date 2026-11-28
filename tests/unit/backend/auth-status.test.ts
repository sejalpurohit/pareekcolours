import { beforeEach, expect, test, vi } from 'vitest';
import type { UserRow } from '@backend/db/database.types';
import type { Ctx } from '@backend/http/context';

vi.mock('@backend/db/cookieClient', () => ({ createCookieClient: vi.fn() }));
vi.mock('@backend/db/adminClient', () => ({ adminClient: vi.fn() }));
import { createCookieClient } from '@backend/db/cookieClient';
import { adminClient } from '@backend/db/adminClient';
import { loadSession, requireActive } from '@backend/auth/session';
import { login } from '@backend/auth/login';
import { POST as logoutRoute } from '../../../src/app/api/auth/logout/route';

const profile: UserRow = { id: 'user-id', email: 'dealer@example.test', full_name: 'Dealer', role: 'dealer', details: null, deleted_at: null, is_active: true, company_name: null, gst_number: null, mobile_number: null, address: null, employee_code: null, joining_date: null, push_devices: [], notifications_seen_at: '2026-11-28T00:00:00Z', created_at: '2026-11-28T00:00:00Z' };
function database(row: UserRow = profile) {
  const signInWithPassword = vi.fn(async () => ({ data: { user: { id: row.id } }, error: null }));
  const signOut = vi.fn(async () => ({ error: null }));
  const db = { auth: { getUser: vi.fn(async () => ({ data: { user: { id: row.id } }, error: null })), signInWithPassword, signOut }, from: vi.fn(() => ({ select: vi.fn(() => ({ eq: vi.fn(() => ({ maybeSingle: vi.fn(async () => ({ data: row, error: null })) })) })) })) } as unknown as Ctx['db'];
  const ctx: Ctx = { db, user: { id: row.id, email: row.email, fullName: row.full_name, role: row.role, details: row.details } };
  return { db, ctx, signInWithPassword, signOut };
}
beforeEach(() => { vi.clearAllMocks(); vi.stubEnv('APP_BASE_URL', 'http://localhost:3000'); });

test('an inactive live session is rejected and works again after reactivation', async () => {
  const row = { ...profile, is_active: false };
  const { db, ctx } = database(row);
  vi.mocked(createCookieClient).mockResolvedValue(db);
  await expect(loadSession()).rejects.toMatchObject({ status: 403, code: 'account_inactive' });
  await expect(requireActive(ctx)).rejects.toMatchObject({ status: 403, code: 'account_inactive' });
  row.is_active = true;
  await expect(loadSession()).resolves.toMatchObject({ user: { id: row.id } });
  await expect(requireActive(ctx)).resolves.toBeUndefined();
});

test('inactive login is refused with a clear account message and no session created', async () => {
  const { db, signInWithPassword } = database({ ...profile, is_active: false });
  vi.mocked(adminClient).mockReturnValue(db);
  await expect(login(db, { email: profile.email, password: 'password123' })).rejects.toMatchObject({ status: 403, code: 'account_inactive', message: expect.stringContaining('reactivate') });
  expect(signInWithPassword).not.toHaveBeenCalled();
});

test('active login still authenticates the supplied password', async () => {
  const { db, signInWithPassword } = database();
  vi.mocked(adminClient).mockReturnValue(db);
  await expect(login(db, { email: profile.email, password: 'password123' })).resolves.toMatchObject({ id: profile.id });
  expect(signInWithPassword).toHaveBeenCalledWith({ email: profile.email, password: 'password123' });
});

test('deleted accounts keep the deleted response, rather than becoming reactivatable', async () => {
  const { db, ctx } = database({ ...profile, is_active: false, deleted_at: '2026-11-28T00:00:00Z' });
  vi.mocked(createCookieClient).mockResolvedValue(db);
  await expect(loadSession()).rejects.toMatchObject({ code: 'account_deleted' });
  await expect(requireActive(ctx)).rejects.toMatchObject({ code: 'account_deleted' });
});

test('logout clears cookies even after the account was deactivated, while preserving origin checks', async () => {
  const { db, signOut } = database({ ...profile, is_active: false });
  vi.mocked(createCookieClient).mockResolvedValue(db);
  const request = (origin: string) => new Request('http://localhost:3000/api/auth/logout', { method: 'POST', headers: { origin } });
  const params = { params: Promise.resolve({}) };
  expect((await logoutRoute(request('https://untrusted.example'), params)).status).toBe(403);
  expect(signOut).not.toHaveBeenCalled();
  expect((await logoutRoute(request('http://localhost:3000'), params)).status).toBe(204);
  expect(signOut).toHaveBeenCalledExactlyOnceWith({ scope: 'local' });
  expect(db.auth.getUser).not.toHaveBeenCalled();
});
