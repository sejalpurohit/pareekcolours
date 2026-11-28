import { afterEach, expect, test, vi } from 'vitest';
import type { Ctx } from '@backend/http/context';

vi.mock('@backend/auth/session', () => ({ requireActive: vi.fn() }));
vi.mock('@backend/address/postal-data', () => ({ getIndiaPincode: vi.fn() }));
import { requireActive } from '@backend/auth/session';
import { getIndiaPincode } from '@backend/address/postal-data';
import { lookupPincode } from '@backend/address/pincode.service';

const ctx = {} as Ctx;
const search = vi.fn();
afterEach(() => vi.resetAllMocks());
function result(offices: { state: string; district: string; area: string }[]) {
  vi.mocked(getIndiaPincode).mockReturnValue({ getByPincode: search } as unknown as ReturnType<typeof getIndiaPincode>);
  search.mockReturnValue({ success: true, data: { data: offices } });
}

test('checks the active account before accessing postal data', async () => {
  vi.mocked(requireActive).mockRejectedValue(new Error('inactive'));
  await expect(lookupPincode(ctx, '700001')).rejects.toThrow('inactive');
  expect(getIndiaPincode).not.toHaveBeenCalled();
});

test.each(['000000', '70000', '7000010', 'SW1A1A', null])('rejects invalid PIN %s before lookup', async pin => {
  await expect(lookupPincode(ctx, pin)).rejects.toThrow();
  expect(getIndiaPincode).not.toHaveBeenCalled();
});

test('returns a canonical state and distinct postal suggestions without inventing a city', async () => {
  result([{ state: 'WEST BENGAL', district: 'KOLKATA', area: 'Lalbazar' }, { state: 'West Bengal', district: 'KOLKATA', area: 'Lalbazar' }, { state: 'WEST BENGAL', district: 'KOLKATA', area: 'B.B.D. Bagh' }]);
  await expect(lookupPincode(ctx, '700001')).resolves.toEqual({ pincode: '700001', state: 'West Bengal', district: 'KOLKATA', localities: ['B.B.D. Bagh', 'Lalbazar'] });
});

test('leaves ambiguous states and districts for manual entry', async () => {
  result([{ state: 'WEST BENGAL', district: 'A', area: 'First' }, { state: 'BIHAR', district: 'B', area: 'Second' }]);
  expect(await lookupPincode(ctx, '700001')).toMatchObject({ state: null, district: null });
});

test('provides a manual-entry error for an unknown PIN', async () => {
  result([]);
  await expect(lookupPincode(ctx, '999999')).rejects.toMatchObject({ code: 'pincode_not_found', status: 404 });
});

test('provides a manual-entry error if the bundled dataset cannot load', async () => {
  vi.mocked(getIndiaPincode).mockImplementation(() => { throw new Error('dataset missing'); });
  await expect(lookupPincode(ctx, '700001')).rejects.toMatchObject({ code: 'pincode_unavailable', status: 503 });
});
