import { expect, it } from 'vitest';
import { z } from 'zod';
import { issuesToFieldErrors } from '@shared/validation';

it('maps actual nested schema failures to form/API field paths', () => {
  const result = z.object({
    address: z.object({ pincode: z.string().regex(/^\d{6}$/, 'Enter six digits.') }),
    items: z.array(z.object({ quantity: z.number().int('Enter a whole number.').positive() })),
  }).safeParse({ address: { pincode: '123' }, items: [{ quantity: 1.5 }] });
  expect(result.success).toBe(false);
  if (!result.success) {
    expect(issuesToFieldErrors(result.error.issues)).toEqual({
      'address.pincode': 'Enter six digits.',
      'items.0.quantity': 'Enter a whole number.',
    });
  }
});

it('preserves last-issue precedence, root errors and input issues', () => {
  const issues = [
    { path: ['name'], message: 'First failure' },
    { path: [], message: 'Form failure' },
    { path: ['name'], message: 'Last failure' },
  ];
  const before = structuredClone(issues);
  expect(issuesToFieldErrors(issues)).toEqual({ name: 'Last failure', '': 'Form failure' });
  expect(issuesToFieldErrors([])).toEqual({});
  expect(issues).toEqual(before);
});
