import type { DeliveryAddress } from '@shared/types';

/** Create a fresh India address draft for profile and order forms. */
export function newDeliveryAddress(): DeliveryAddress {
  return { line1: '', line2: '', pincode: '', city: '', state: '', country: 'IN' };
}
