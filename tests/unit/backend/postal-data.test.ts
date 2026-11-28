import { expect, test } from 'vitest';
import { getIndiaPincode } from '@backend/address/postal-data';

test('the server adapter loads the bundled postal dataset through the working Node entry', () => {
  const result = getIndiaPincode().getByPincode('700001');
  expect(result.success).toBe(true);
  expect(result.data?.data[0]).toMatchObject({ pincode: '700001', state: 'WEST BENGAL' });
});
