import { expect, test } from 'vitest';
import { createUserSchema, updateUserSchema } from '@shared/schemas/user';

const dealer = { fullName: ' Dealer ', email: 'DEALER@EXAMPLE.COM', role: 'dealer', password: 'password1' };
const salesperson = { ...dealer, role: 'salesman' };
const address = { line1: '12 Strand Road', line2: '', pincode: '700001', city: 'Kolkata', state: 'West Bengal', country: 'IN' };
const dealerId = '10000000-0000-4000-8000-000000000001';

test('new accounts default active while older incomplete profiles remain editable', () => {
  expect(createUserSchema.parse(dealer)).toMatchObject({ fullName: 'Dealer', email: 'dealer@example.com', isActive: true });
  expect(createUserSchema.parse({ ...dealer, isActive: false }).isActive).toBe(false);
  expect(updateUserSchema.parse({ fullName: 'New name' })).toEqual({ fullName: 'New name' });
  expect(updateUserSchema.parse({ isActive: false })).toEqual({ isActive: false });
  expect(createUserSchema.safeParse({ ...dealer, isActive: 'false' }).success).toBe(false);
});

test('profile text trims, GST uppercases, and blank optional values clear stored fields', () => {
  expect(createUserSchema.parse({ ...dealer, companyName: ' Firm ', gstNumber: '27abcde1234f1z5', mobileNumber: '9876543210' }))
    .toMatchObject({ companyName: 'Firm', gstNumber: '27ABCDE1234F1Z5', mobileNumber: '9876543210' });
  expect(updateUserSchema.parse({ companyName: ' ', gstNumber: ' ', employeeCode: '', mobileNumber: '', joiningDate: '', address: null, password: '' }))
    .toEqual({ companyName: null, gstNumber: null, employeeCode: null, mobileNumber: null, joiningDate: null, address: null, password: undefined });
  for (const change of [{ companyName: 'x'.repeat(201) }, { gstNumber: 'INVALID' }, { mobileNumber: '12345' }, { mobileNumber: '+919876543210' }]) {
    expect(updateUserSchema.safeParse(change).success).toBe(false);
  }
});

test('profile addresses share delivery rules and allow a completely blank address', () => {
  expect(createUserSchema.parse({ ...dealer, address: { ...address, line1: ' 12 Strand Road ' } }).address).toEqual(address);
  expect(updateUserSchema.parse({ address: { line1: '', line2: ' ', pincode: '', city: '', state: '', country: 'IN' } }).address).toBeNull();
  for (const change of [{ line1: '' }, { city: '' }, { pincode: '012345' }, { state: 'California' }, { country: 'US' }]) {
    expect(updateUserSchema.safeParse({ address: { ...address, ...change } }).success).toBe(false);
  }
  const partial = updateUserSchema.safeParse({ address: { ...address, city: '' } });
  expect(partial.success).toBe(false);
  if (!partial.success) expect(partial.error.issues.some(issue => issue.path.join('.') === 'address.city')).toBe(true);
});

test('salesperson fields accept multiple unique dealers and real joining dates', () => {
  expect(createUserSchema.parse({ ...salesperson, employeeCode: ' S001 ', joiningDate: '2024-02-29', assignedDealerIds: [dealerId, dealerId.replace(/1$/, '2')] }))
    .toMatchObject({ employeeCode: 'S001', joiningDate: '2024-02-29', assignedDealerIds: [dealerId, dealerId.replace(/1$/, '2')] });
  for (const change of [{ joiningDate: '2026-02-30' }, { employeeCode: 'x'.repeat(51) }, { assignedDealerIds: [dealerId, dealerId] }, { assignedDealerIds: ['invalid'] }]) {
    expect(createUserSchema.safeParse({ ...salesperson, ...change }).success).toBe(false);
  }
});

test('creation rejects mismatched profile fields and updates strip privileged properties', () => {
  expect(createUserSchema.safeParse({ ...dealer, assignedDealerIds: [dealerId] }).success).toBe(false);
  expect(createUserSchema.safeParse({ ...dealer, employeeCode: 'S1' }).success).toBe(false);
  expect(createUserSchema.safeParse({ ...salesperson, companyName: 'Firm' }).success).toBe(false);
  expect(updateUserSchema.parse({ role: 'admin', deletedAt: null, isActive: true })).toEqual({ isActive: true });
  expect(updateUserSchema.safeParse({ password: 'short' }).success).toBe(false);
});
