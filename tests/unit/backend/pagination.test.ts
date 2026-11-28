import { expect, test, vi } from 'vitest';
import { readAllPages } from '@backend/db/pagination';

test.each([500, 1000])('reads %i-row inclusive pages without skipping boundary rows', async pageSize => {
  const source = Array.from({ length: pageSize * 2 }, (_, id) => ({ id }));
  const fetchPage = vi.fn(async (start: number, end: number) => ({ data: source.slice(start, end + 1), error: null }));

  expect(await readAllPages(fetchPage, pageSize)).toEqual(source);
  expect(fetchPage.mock.calls).toEqual([[0, pageSize - 1], [pageSize, pageSize * 2 - 1], [pageSize * 2, pageSize * 3 - 1]]);
});

test('default pages preserve row order and stop on the first short page', async () => {
  const source = Array.from({ length: 1001 }, (_, id) => ({ id: 1001 - id }));
  const fetchPage = vi.fn(async (start: number, end: number) => ({ data: source.slice(start, end + 1), error: null }));

  expect(await readAllPages(fetchPage)).toEqual(source);
  expect(fetchPage.mock.calls).toEqual([[0, 999], [1000, 1999]]);
});

test('an empty database response produces an empty list and no follow-up request', async () => {
  const fetchPage = vi.fn(async () => ({ data: null, error: null }));

  expect(await readAllPages(fetchPage)).toEqual([]);
  expect(fetchPage).toHaveBeenCalledOnce();
});

test('a later page failure rejects instead of returning an incomplete list', async () => {
  const fetchPage = vi.fn()
    .mockResolvedValueOnce({ data: Array.from({ length: 1000 }, (_, id) => ({ id })), error: null })
    .mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'private database detail' } });

  await expect(readAllPages(fetchPage)).rejects.toMatchObject({ status: 403, code: 'forbidden', message: 'You are not allowed to do this.' });
  expect(fetchPage).toHaveBeenCalledTimes(2);
});
