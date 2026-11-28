import type { DeliveryAddress } from './types';

/** India-only reference choices; delivery addresses retain the selected name. */
export const INDIA_STATES = [
  'Andaman and Nicobar Islands',
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chandigarh',
  'Chhattisgarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jammu and Kashmir',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Ladakh',
  'Lakshadweep',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Puducherry',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
] as const;

export interface PincodeLookup {
  pincode: string;
  state: string | null;
  district: string | null;
  localities: string[];
}

function stateKey(value: string): string {
  return value.trim().toLowerCase().replace(/&/g, 'and').replace(/[^a-z]/g, '');
}

/** Postal datasets can retain former names or abbreviations. */
export function normalizeIndianState(value: string): typeof INDIA_STATES[number] | null {
  const key = stateKey(value);
  const aliases: Record<string, typeof INDIA_STATES[number]> = {
    orissa: 'Odisha', uttaranchal: 'Uttarakhand', pondicherry: 'Puducherry',
    nctofdelhi: 'Delhi', nationalcapitalterritoryofdelhi: 'Delhi',
    andamannicobarislands: 'Andaman and Nicobar Islands',
    dadraandnagarhaveli: 'Dadra and Nagar Haveli and Daman and Diu',
    damananddiu: 'Dadra and Nagar Haveli and Daman and Diu',
  };
  return INDIA_STATES.find(state => stateKey(state) === key) ?? aliases[key] ?? null;
}

export function formatDeliveryAddress(address: DeliveryAddress): string[] {
  return [address.line1, address.line2, `${address.city}, ${address.state} ${address.pincode}`, 'India'].filter(Boolean);
}
