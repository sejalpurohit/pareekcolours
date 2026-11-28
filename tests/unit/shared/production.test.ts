import { expect, test } from 'vitest';
import { PENDING_PRODUCTION_STATUSES, productionQuerySchema } from '@shared/schemas/production';

test('production defaults to outstanding order statuses while optional inputs stay empty', () => {
  expect(productionQuerySchema.parse({ status: '', product: null, quality: '', from: '', to: '' })).toEqual({ status: 'pending' });
  expect(PENDING_PRODUCTION_STATUSES).toEqual(['created', 'confirmed', 'in_production']);
});

test('exact product and optional quality labels are trimmed without rewriting literal search characters', () => {
  expect(productionQuerySchema.parse({ product: '  Paint + 20%  ', quality: ' Premium ', search: '  %,_(Paint)  ', status: 'all' })).toEqual({ product: 'Paint + 20%', quality: 'Premium', search: '%,_(Paint)', status: 'all' });
  expect(productionQuerySchema.parse({ product: 'Thinner', noQuality: 'true', status: 'confirmed' })).toMatchObject({ product: 'Thinner', noQuality: 'true' });
});

test.each([
  { quality: 'Premium' }, { noQuality: 'true' }, { product: 'Paint', quality: 'Premium', noQuality: 'true' },
  { product: 'Paint', noQuality: 'false' }, { product: '   ' }, { quality: 'x'.repeat(101), product: 'Paint' },
  { search: 'x'.repeat(101) }, { status: 'made' },
])('production rejects invalid or ambiguous filters: %j', query => {
  expect(productionQuerySchema.safeParse(query).success).toBe(false);
});

test('production accepts real inclusive date ranges and identifies invalid dates/ranges', () => {
  expect(productionQuerySchema.parse({ from: '2028-02-29', to: '2028-02-29' }).from).toBe('2028-02-29');
  for (const query of [{ from: '0000-01-01' }, { from: '2026-02-29' }, { to: '2026-11-31' }, { from: '28-11-2026' }, { from: '2026-11-29', to: '2026-11-28' }]) {
    expect(productionQuerySchema.safeParse(query).success).toBe(false);
  }
  expect(productionQuerySchema.safeParse({ from: '2026-11-29', to: '2026-11-28' }).error?.issues[0].path).toEqual(['to']);
});
