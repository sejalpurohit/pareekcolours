import { expect, test } from 'vitest';
import { INDIA_STATES, formatDeliveryAddress, normalizeIndianState } from '@shared/india-address';

test('India address choices include every state and union territory once', () => {
  expect(INDIA_STATES).toHaveLength(36);
  expect(new Set(INDIA_STATES).size).toBe(36);
  expect(INDIA_STATES).toEqual(expect.arrayContaining(['Delhi', 'Ladakh', 'Jammu and Kashmir', 'Dadra and Nagar Haveli and Daman and Diu', 'West Bengal']));
});

test.each([
  ['WEST BENGAL', 'West Bengal'], ['ORISSA', 'Odisha'], ['PONDICHERRY', 'Puducherry'],
  ['JAMMU & KASHMIR', 'Jammu and Kashmir'], ['ANDAMAN & NICOBAR ISLANDS', 'Andaman and Nicobar Islands'],
  ['NCT OF DELHI', 'Delhi'], ['UTTARANCHAL', 'Uttarakhand'], ['Overseas', null],
])('normalizes postal state %s', (postal, state) => {
  expect(normalizeIndianState(postal)).toBe(state);
});

test('formats the submitted destination with optional line two and fixed India', () => {
  expect(formatDeliveryAddress({ line1: '22 B.R.B. Basu Road', line2: '', pincode: '700001', city: 'Kolkata', state: 'West Bengal', country: 'IN' })).toEqual(['22 B.R.B. Basu Road', 'Kolkata, West Bengal 700001', 'India']);
});
