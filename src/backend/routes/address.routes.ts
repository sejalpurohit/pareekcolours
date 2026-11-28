import 'server-only';
import { withApi } from '@backend/http/handler';
import { lookupPincodeController } from '@backend/controllers/address.controller';

export const lookupPincodeRoute = withApi({ auth: 'user' }, lookupPincodeController);
