import { afterEach, expect, test, vi } from 'vitest';
import type { CatalogRow, Json } from '@backend/db/database.types';
import type { Ctx } from '@backend/http/context';
import type { Role } from '@shared/types';

vi.mock('@backend/db/cookieClient', () => ({ createCookieClient: vi.fn() }));
vi.mock('@backend/models/catalog.model', () => ({ catalogRows: vi.fn(), maxSortOrder: vi.fn() }));
import { catalogRows } from '@backend/models/catalog.model';
import { listCatalog } from '@backend/catalog/catalog.service';

const common = { sort_order: 0, deleted_at: null, created_at: '2026-11-28T12:00:00Z', variants: null };
const rows: CatalogRow[] = [
  { ...common, id: 'ready', type: 'product', name: 'Ready Paint', variants: [{ quality: 'Premium', shades: ['Ivory'], packSizes: ['4 L'] }] as Json },
  { ...common, id: 'unconfigured', type: 'product', name: 'Awaiting configuration' },
  { ...common, id: 'deleted', type: 'product', name: 'Deleted product', deleted_at: '2026-11-28T12:00:00Z', variants: [{ quality: null, shades: [], packSizes: ['20 L'] }] as Json },
  { ...common, id: 'premium', type: 'quality', name: 'Premium' },
  { ...common, id: 'unused-quality', type: 'quality', name: 'Unused quality' },
  { ...common, id: 'ivory', type: 'shade', name: 'Ivory' },
  { ...common, id: 'unused-shade', type: 'shade', name: 'Unused shade' },
  { ...common, id: 'four', type: 'pack_size', name: '4 L' },
  { ...common, id: 'unused-pack', type: 'pack_size', name: '20 L' },
];

function context(role: Role, deleted = false): Ctx {
  const profile = { role, is_active: true, deleted_at: deleted ? '2026-11-28T12:00:00Z' : null };
  const db = { from: vi.fn(() => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: profile, error: null }) }) }) })) } as unknown as Ctx['db'];
  return { db, user: { id: 'user', email: 'user@example.test', fullName: 'User', role, details: null } };
}

afterEach(() => vi.clearAllMocks());

test.each(['dealer', 'salesman'] as const)('%s receives only ready admin-assigned products and options, even when requesting deleted data', async role => {
  const ctx = context(role);
  vi.mocked(catalogRows).mockResolvedValue(rows);
  const result = await listCatalog(ctx, { includeDeleted: true });
  expect(catalogRows).toHaveBeenCalledExactlyOnceWith(ctx, false);
  expect(result.products.map(product => product.name)).toEqual(['Ready Paint']);
  expect(result.products[0].variants).toEqual([{ quality: 'Premium', shades: ['Ivory'], packSizes: ['4 L'] }]);
  expect(result.qualities.map(item => item.name)).toEqual(['Premium']);
  expect(result.shades.map(item => item.name)).toEqual(['Ivory']);
  expect(result.packSizes.map(item => item.name)).toEqual(['4 L']);
});

test('the admin retains full master data and products awaiting configuration', async () => {
  const ctx = context('admin');
  vi.mocked(catalogRows).mockResolvedValue(rows);
  const result = await listCatalog(ctx, { includeDeleted: true });
  expect(catalogRows).toHaveBeenCalledExactlyOnceWith(ctx, true);
  expect(result.products.map(product => product.name)).toEqual(['Ready Paint', 'Awaiting configuration', 'Deleted product']);
  expect(result.shades.map(item => item.name)).toEqual(['Ivory', 'Unused shade']);
  expect(result.qualities.map(item => item.name)).toEqual(['Premium', 'Unused quality']);
  expect(result.packSizes.map(item => item.name)).toEqual(['4 L', '20 L']);
});

test.each(['dealer', 'salesman'] as const)('deleted %s accounts cannot read the ordering catalogue', async role => {
  await expect(listCatalog(context(role, true))).rejects.toMatchObject({ status: 403, code: 'account_deleted' });
  expect(catalogRows).not.toHaveBeenCalled();
});
