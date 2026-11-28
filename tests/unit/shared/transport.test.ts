import { expect, test } from 'vitest';
import { createTransportSchema, updateTransportSchema, transportListQuerySchema } from '@shared/schemas/transport';

test('transport creation normalizes names and defaults active', () => {
  expect(createTransportSchema.parse({ name: '  Shree   Roadways  ', contactPerson: ' Ramesh ', phone: ' 9876543210 ' }))
    .toEqual({ name: 'Shree Roadways', contactPerson: 'Ramesh', phone: '9876543210', isActive: true });
  expect(createTransportSchema.parse({ name: 'Roadways', isActive: false }).isActive).toBe(false);
});

test('optional contact and phone may be blank or explicitly cleared', () => {
  expect(updateTransportSchema.parse({ contactPerson: ' ', phone: ' ' })).toEqual({ contactPerson: null, phone: null });
  expect(updateTransportSchema.parse({ contactPerson: null, phone: null })).toEqual({ contactPerson: null, phone: null });
  expect(createTransportSchema.parse({ name: 'Roadways' })).toEqual({ name: 'Roadways', isActive: true });
});

test('transport validation rejects empty names, invalid phones and excessive text', () => {
  for (const change of [{ name: ' ' }, { name: 'x'.repeat(101) }, { contactPerson: 'x'.repeat(101) }, { phone: '12345' }, { phone: '++919876543210' }, { phone: '1234567890123456' }, { phone: '1' + ' '.repeat(29) + '234567' }, { phone: 'abcdefghij' }, { isActive: 'false' }]) {
    expect(createTransportSchema.safeParse({ name: 'Roadways', ...change }).success).toBe(false);
  }
});

test('patches require an editable value and strip server-owned fields', () => {
  expect(updateTransportSchema.safeParse({}).success).toBe(false);
  expect(updateTransportSchema.safeParse({ id: 'spoof', deletedAt: null }).success).toBe(false);
  expect(updateTransportSchema.parse({ isActive: false, id: 'spoof', deletedAt: null, createdAt: 'yesterday' })).toEqual({ isActive: false });
});

test('transport filters accept bounded literal search and known account statuses', () => {
  expect(transportListQuerySchema.parse({})).toEqual({ status: 'all' });
  expect(transportListQuerySchema.parse({ status: 'inactive', search: '  %_ Roadways ' })).toEqual({ status: 'inactive', search: '%_ Roadways' });
  expect(transportListQuerySchema.safeParse({ status: 'deleted' }).success).toBe(false);
  expect(transportListQuerySchema.safeParse({ search: 'x'.repeat(101) }).success).toBe(false);
});

test('transport phones allow local landlines and formatted international numbers without losing formatting', () => {
  for (const phone of ['03322345678', '2234567', '+91 (33) 2234-5678', '(033) 2234 5678']) {
    expect(createTransportSchema.parse({ name: 'Roadways', phone: ` ${phone} ` }).phone).toBe(phone);
  }
});
