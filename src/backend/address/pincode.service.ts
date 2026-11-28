import 'server-only';
import { z } from 'zod';
import { getIndiaPincode } from './postal-data';
import { requireActive } from '@backend/auth/session';
import type { Ctx } from '@backend/http/context';
import { AppError } from '@backend/http/errors';
import { normalizeIndianState, type PincodeLookup } from '@shared/india-address';

const pincodeSchema = z.string().regex(/^[1-9][0-9]{5}$/, 'Enter a valid six-digit Indian PIN code.');

/** Postal assistance only: a district or post-office area is not a city. */
export async function lookupPincode(ctx: Ctx, input: unknown): Promise<PincodeLookup> {
  await requireActive(ctx);
  const pincode = pincodeSchema.parse(input);
  try {
    // The package's Node entry point loads the bundled dataset once on the server.
    const result = getIndiaPincode().getByPincode(pincode, { limit: 1000 });
    if (!result.success || !result.data?.data.length) {
      throw new AppError('pincode_not_found', 404, 'PIN code not found. Check it and enter your city and state manually.');
    }
    const offices = result.data.data;
    const states = new Set(offices.map(office => normalizeIndianState(office.state)).filter((state): state is NonNullable<typeof state> => state !== null));
    const districts = new Set(offices.map(office => office.district.trim()).filter(Boolean));
    return {
      pincode,
      state: states.size === 1 ? [...states][0] : null,
      district: districts.size === 1 ? [...districts][0] : null,
      localities: [...new Set(offices.map(office => office.area.trim()).filter(Boolean))].sort().slice(0, 100),
    };
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError('pincode_unavailable', 503, 'PIN lookup is unavailable. Enter your city and state manually.');
  }
}
