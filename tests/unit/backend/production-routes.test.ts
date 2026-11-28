import { afterEach, expect, test, vi } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import ExcelJS from 'exceljs';
import type { Database } from '@backend/db/database.types';
import type { Ctx } from '@backend/http/context';
import type { ProductionData } from '@shared/api-types';
import type { Role } from '@shared/types';

vi.mock('@backend/auth/session', async importOriginal => ({ ...await importOriginal<typeof import('@backend/auth/session')>(), loadSession: vi.fn() }));
import { loadSession } from '@backend/auth/session';
import { GET as getReport } from '../../../src/app/api/production/route';
import { GET as getExport } from '../../../src/app/api/production/export/route';

const report: ProductionData = { summary: { orderCount: 1, productCount: 1, totalPacks: 5, groupCount: 1, accountCount: 1 }, rows: [{
  product: 'Paint', quality: 'Premium', shade: null, packSize: '20ltr Drum & Paste', packs: 5, orderCount: 1, accountCount: 1,
  orders: [{ orderId: 'ORD-234567', createdAt: '2026-11-28T04:30:00Z', status: 'confirmed', placedBy: { id: 'dealer-id', fullName: 'Dealer', role: 'dealer' }, packs: 5 }],
}] };
function session(role: Role = 'admin') {
  const rpcBodies: unknown[] = [];
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const rpc = new URL(String(input)).pathname.endsWith('/rpc/production_data');
    if (rpc) rpcBodies.push(JSON.parse(String(init?.body)));
    return Response.json(rpc ? report : { role, is_active: true, deleted_at: null });
  });
  const db = createClient<Database>('http://127.0.0.1:54321', 'unit-test-key', { global: { fetch }, auth: { persistSession: false, autoRefreshToken: false } });
  const ctx: Ctx = { db, user: { id: 'user', fullName: 'User', email: 'user@example.test', role, details: null } };
  vi.mocked(loadSession).mockResolvedValue(ctx);
  return { fetch, rpcBodies };
}
const request = (handler: typeof getReport, query = '') => handler(new Request(`http://localhost:3000/api/production${query}`), { params: Promise.resolve({}) });
afterEach(() => vi.clearAllMocks());

test.each([['report', getReport], ['export', getExport]] as const)('production %s requires a session', async (_, handler) => {
  vi.mocked(loadSession).mockResolvedValue(null);
  const response = await request(handler);
  expect(response.status).toBe(401);
  expect(response.headers.get('cache-control')).toBe('no-store');
});

test.each(['dealer', 'salesman'] as const)('%s cannot read or export production information', async role => {
  const { fetch } = session(role);
  expect((await request(getReport)).status).toBe(403);
  expect((await request(getExport)).status).toBe(403);
  expect(fetch).not.toHaveBeenCalled();
});

test('admin report returns consolidated private data and the export uses identical selection and numeric totals', async () => {
  const { rpcBodies } = session();
  const query = '?product=Paint&quality=Premium&status=confirmed&from=2026-11-28&to=2026-11-28&search=%25_';
  const response = await request(getReport, query);
  expect(response.status).toBe(200);
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(await response.json()).toEqual(report);
  const exported = await request(getExport, query);
  expect(exported.status).toBe(200);
  expect(exported.headers.get('cache-control')).toBe('no-store');
  expect(exported.headers.get('content-type')).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  expect(exported.headers.get('content-disposition')).toMatch(/^attachment; filename="production-data-Paint-Premium-/);
  expect(exported.headers.get('x-content-type-options')).toBe('nosniff');
  expect(rpcBodies).toEqual(Array(2).fill({ p_product: 'Paint', p_quality: 'Premium', p_no_quality: false, p_statuses: ['confirmed'], p_from: '2026-11-27T18:30:00.000Z', p_to_exclusive: '2026-11-28T18:30:00.000Z', p_search: '%_' }));
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(Buffer.from(await exported.arrayBuffer()) as unknown as ExcelJS.Buffer);
  expect(workbook.worksheets.map(sheet => sheet.name)).toEqual(['Production Data', 'Contributing Orders']);
  const values = workbook.getWorksheet('Production Data')!.lastRow!.values;
  expect(values).toEqual([undefined, 'Paint', 'Premium', '', '20ltr Drum & Paste', 5, 1, 1]);
});

test.each(['?from=2026-02-30', '?quality=Premium', '?from=2026-11-29&to=2026-11-28', '?status=invalid'])('both production endpoints reject invalid filters before running the aggregate: %s', async query => {
  const { rpcBodies } = session();
  for (const handler of [getReport, getExport]) {
    const response = await request(handler, query);
    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe('invalid_input');
  }
  expect(rpcBodies).toHaveLength(0);
});
