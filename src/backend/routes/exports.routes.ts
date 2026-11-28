import 'server-only';
import { withApi } from '@backend/http/handler';
import { exportDataController } from '@backend/controllers/exports.controller';

export const exportDataRoute = withApi({auth: "admin"}, exportDataController);
