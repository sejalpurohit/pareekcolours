import 'server-only';
import { withApi } from '@backend/http/handler';
import { getProductionDataController, exportProductionDataController } from '@backend/controllers/production.controller';

export const getProductionDataRoute = withApi({ auth: 'admin' }, getProductionDataController);
export const exportProductionDataRoute = withApi({ auth: 'admin' }, exportProductionDataController);
