import 'server-only';
import type { ApiAction } from '@backend/http/context';
import { lookupPincode } from '@backend/address/pincode.service';

export const lookupPincodeController: ApiAction = async ({ req, ctx }) =>
  lookupPincode(ctx!, new URL(req.url).searchParams.get('pincode'));
