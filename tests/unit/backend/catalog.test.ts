import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { CatalogRow, Json } from '@backend/db/database.types';
import type { Ctx } from '@backend/http/context';
import type { ProductVariant, Role } from '@shared/types';

vi.mock('@backend/db/cookieClient', () => ({ createCookieClient: vi.fn() }));
vi.mock('@backend/auth/session', async importOriginal => ({
  ...await importOriginal<typeof import('@backend/auth/session')>(),
  loadSession: vi.fn(),
}));
import { loadSession } from '@backend/auth/session';
import { addCatalogItem, deleteCatalogItem, updateCatalogItem } from '@backend/catalog/catalog.service';
import { PATCH } from '../../../src/app/api/catalog/[id]/route';

const originalVariants: ProductVariant[] = [{ quality: 'Premium', shades: [], packSizes: ['1 L'] }];
const row: CatalogRow = { id: 'product-1', type: 'product', name: 'Aluminum Paint', variants: originalVariants as unknown as Json, sort_order: 0, deleted_at: null, created_at: '2026-11-28T12:00:00Z' };
type SaveArgs = { p_product_id: string | null; p_name: string; p_variants: Json | null };
type DbFailure = { code: string; message: string };

// Model persistence at the database boundary, without connecting to an app DB.
// Configured writes must commit through one atomic operation before readback.
function database(seed: CatalogRow | null = row, profile: { role: Role; deleted_at: string | null } = { role: 'admin', deleted_at: null }) {
  let persisted = seed ? structuredClone(seed) : null;
  const read = {
    single: vi.fn(async () => ({ data: persisted, error: null })),
    maybeSingle: vi.fn(async () => ({ data: persisted?.deleted_at ? null : persisted, error: null })),
  };
  const filtered = { ...read, is: vi.fn(() => read) };
  const selected = { eq: vi.fn(() => filtered) };
  const catalog = { select: vi.fn(() => selected), insert: vi.fn(), update: vi.fn() };
  const users = { select: vi.fn(() => ({ eq: vi.fn(() => ({ maybeSingle: vi.fn(async () => ({ data: { ...profile, is_active: true }, error: null })) })) })) };
  const from = vi.fn((table: string) => table === 'users' ? users : catalog);
  const rpc = vi.fn(async (_procedure: string, input: SaveArgs): Promise<{ data: string | null; error: DbFailure | null }> => {
    persisted = { ...(persisted ?? row), id: input.p_product_id ?? 'new-product', name: input.p_name, variants: input.p_variants };
    return { data: persisted.id, error: null };
  });
  return { db: { from, rpc } as unknown as Ctx['db'], from, rpc, catalog, read, persisted: () => persisted };
}
function context(db: Ctx['db'], role: Role = 'admin'): Ctx {
  return { db, user: { id: 'user-1', email: 'user@example.test', fullName: 'Test User', role, details: null } };
}
function patch(input: unknown, id = row.id) {
  return PATCH(new Request(`http://localhost:3000/api/catalog/${id}`, { method: 'PATCH', headers: { origin: 'http://localhost:3000', 'content-type': 'application/json' }, body: JSON.stringify(input) }), { params: Promise.resolve({ id }) });
}

beforeEach(() => { vi.stubEnv('APP_BASE_URL', 'http://localhost:3000'); });
afterEach(() => { vi.clearAllMocks(); vi.unstubAllEnvs(); });

test('admin creation saves product options together and returns persisted configuration', async () => {
  const store = database(null);
  const result = await addCatalogItem(context(store.db), { type: 'product', name: '  New   Paint ', variants: [{ quality: ' Standard ', shades: [' Blue ', 'Blue'], packSizes: [' 5 L '] }] });
  const variants = [{ quality: 'Standard', shades: ['Blue'], packSizes: ['5 L'] }];
  expect(store.rpc).toHaveBeenCalledExactlyOnceWith('save_catalog_product', { p_product_id: null, p_name: 'New Paint', p_variants: variants });
  expect(result).toMatchObject({ id: 'new-product', name: 'New Paint', variants });
  expect(store.persisted()?.variants).toEqual(variants);
  expect(store.catalog.insert).not.toHaveBeenCalled();
  expect(store.catalog.update).not.toHaveBeenCalled();
});

test('catalog saves independent product lists even when an older client sends different quality groups', async () => {
  const store = database(null);
  const result = await addCatalogItem(context(store.db), { type: 'product', name: 'New Paint', variants: [
    { quality: 'Premium', shades: ['White'], packSizes: ['1 L'] },
    { quality: 'BQ', shades: ['Blue'], packSizes: ['4 L'] },
  ] });
  const variants = [
    { quality: 'Premium', shades: ['White', 'Blue'], packSizes: ['1 L', '4 L'] },
    { quality: 'BQ', shades: ['White', 'Blue'], packSizes: ['1 L', '4 L'] },
  ];
  expect(store.rpc).toHaveBeenCalledExactlyOnceWith('save_catalog_product', { p_product_id: null, p_name: 'New Paint', p_variants: variants });
  expect(result.variants).toEqual(variants);
});

test('PATCH keeps the product identity while saving its name and optional attributes', async () => {
  const store = database();
  vi.mocked(loadSession).mockResolvedValue(context(store.db));
  const variants = [{ quality: null, shades: [], packSizes: ['10Kgs'] }];
  const response = await patch({ name: 'PARCON IWC+', variants });
  expect(response.status).toBe(200);
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(await response.json()).toMatchObject({ item: { id: row.id, name: 'PARCON IWC+', variants } });
  expect(store.rpc).toHaveBeenCalledExactlyOnceWith('save_catalog_product', { p_product_id: row.id, p_name: 'PARCON IWC+', p_variants: variants });
  expect(store.catalog.update).not.toHaveBeenCalled();
});

test('renaming preserves saved choices and an explicit null restores the shared workflow', async () => {
  const store = database();
  await updateCatalogItem(context(store.db), row.id, { name: 'Renamed Paint' });
  expect(store.persisted()).toMatchObject({ id: row.id, name: 'Renamed Paint', variants: originalVariants });
  const restored = await updateCatalogItem(context(store.db), row.id, { variants: null });
  expect(restored).toMatchObject({ id: row.id, name: 'Renamed Paint', variants: null });
  expect(store.rpc).toHaveBeenLastCalledWith('save_catalog_product', { p_product_id: row.id, p_name: 'Renamed Paint', p_variants: null });
});

test.each(['dealer', 'salesman'] as const)('%s accounts cannot change the catalog through service calls or PATCH', async role => {
  const store = database();
  const ctx = context(store.db, role);
  await expect(addCatalogItem(ctx, { type: 'product', name: 'Unauthorized' })).rejects.toMatchObject({ status: 403 });
  await expect(updateCatalogItem(ctx, row.id, { name: 'Unauthorized' })).rejects.toMatchObject({ status: 403 });
  await expect(deleteCatalogItem(ctx, row.id)).rejects.toMatchObject({ status: 403 });
  vi.mocked(loadSession).mockResolvedValue(ctx);
  expect((await patch({ variants: null })).status).toBe(403);
  expect(store.from).not.toHaveBeenCalled();
  expect(store.rpc).not.toHaveBeenCalled();
});

test('deleted or demoted admin sessions cannot update product configuration', async () => {
  for (const profile of [{ role: 'admin' as const, deleted_at: '2026-11-28T12:00:00Z' }, { role: 'dealer' as const, deleted_at: null }]) {
    const store = database(row, profile);
    vi.mocked(loadSession).mockResolvedValue(context(store.db));
    expect((await patch({ variants: null })).status).toBe(403);
    expect(store.rpc).not.toHaveBeenCalled();
    expect(store.catalog.select).not.toHaveBeenCalled();
  }
});

test('invalid configuration returns validation details before writing anything', async () => {
  const store = database();
  vi.mocked(loadSession).mockResolvedValue(context(store.db));
  const response = await patch({ variants: [{ quality: 'Premium', shades: [], packSizes: [] }] });
  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({ error: { code: 'invalid_input', fields: { 'variants.0.packSizes': expect.any(String) } } });
  expect(store.rpc).not.toHaveBeenCalled();
  expect(store.catalog.select).not.toHaveBeenCalled();
});

test('deleted products and shared option entries cannot be configured as products', async () => {
  for (const [seed, status] of [[{ ...row, deleted_at: '2026-11-28T12:00:00Z' }, 404], [{ ...row, type: 'shade' as const, variants: null }, 400]] as const) {
    const store = database(seed);
    vi.mocked(loadSession).mockResolvedValue(context(store.db));
    expect((await patch({ variants: null })).status).toBe(status);
    expect(store.rpc).not.toHaveBeenCalled();
  }
});

test('a rejected atomic save returns its conflict and leaves the existing product unchanged', async () => {
  const store = database();
  store.rpc.mockResolvedValueOnce({ data: null, error: { code: '23505', message: 'duplicate database detail' } });
  vi.mocked(loadSession).mockResolvedValue(context(store.db));
  const response = await patch({ name: 'Duplicate Paint', variants: null });
  expect(response.status).toBe(409);
  expect(await response.json()).toMatchObject({ error: { code: 'duplicate' } });
  expect(store.persisted()).toEqual(row);
  expect(store.read.single).not.toHaveBeenCalled();
});

test('a missing master choice rejects a new product without creating either product or master data', async () => {
  const store = database(null);
  store.rpc.mockResolvedValueOnce({ data: null, error: { code: '22023', message: 'master_item_unavailable' } });
  await expect(addCatalogItem(context(store.db), { type: 'product', name: 'New Paint', variants: [{ quality: 'Unknown quality', shades: ['Unknown shade'], packSizes: ['Unknown size'] }] }))
    .rejects.toMatchObject({ status: 400, message: expect.stringMatching(/master lists/i) });
  expect(store.persisted()).toBeNull();
  expect(store.catalog.insert).not.toHaveBeenCalled();
  expect(store.catalog.update).not.toHaveBeenCalled();
  expect(store.read.single).not.toHaveBeenCalled();
});

test('a stale master selection returns useful feedback and preserves the saved product', async () => {
  const store = database();
  store.rpc.mockResolvedValueOnce({ data: null, error: { code: '22023', message: 'master_item_unavailable' } });
  vi.mocked(loadSession).mockResolvedValue(context(store.db));
  const response = await patch({ variants: [{ quality: 'Premium', shades: ['Removed shade'], packSizes: ['1 L'] }] });
  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({ error: { code: 'invalid_input', message: expect.stringMatching(/no longer available.*master lists/i) } });
  expect(store.persisted()).toEqual(row);
  expect(store.catalog.insert).not.toHaveBeenCalled();
  expect(store.read.single).not.toHaveBeenCalled();
});

test('admins add a reusable quality through the master catalog endpoint', async () => {
  const store = database();
  const quality: CatalogRow = { ...row, id: 'quality-1', type: 'quality', name: 'Premium Grade', variants: null };
  store.catalog.insert.mockReturnValue({ select: () => ({ single: async () => ({ data: quality, error: null }) }) });
  const result = await addCatalogItem(context(store.db), { type: 'quality', name: ' Premium   Grade ' });
  expect(store.catalog.insert).toHaveBeenCalledExactlyOnceWith({ type: 'quality', name: 'Premium Grade', sort_order: 0 });
  expect(result).toMatchObject({ id: 'quality-1', type: 'quality', name: 'Premium Grade' });
  expect(result).not.toHaveProperty('variants');
  expect(store.rpc).not.toHaveBeenCalled();
});


test('a database combined-list limit failure gives product-level feedback', async () => {
  const store = database();
  store.rpc.mockResolvedValueOnce({ data: null, error: { code: '22023', message: 'product_options_too_many_choices' } });
  await expect(updateCatalogItem(context(store.db), row.id, { name: 'Paint' }))
    .rejects.toMatchObject({ status: 400, message: 'Use at most 500 shades and 500 pack sizes for the product.' });
});
