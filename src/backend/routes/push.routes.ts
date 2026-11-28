import 'server-only';
import { withApi } from '@backend/http/handler';
import { addPushDeviceController, removePushDeviceController } from '@backend/controllers/push.controller';

export const addPushDeviceRoute = withApi({auth: "admin"}, addPushDeviceController);
export const removePushDeviceRoute = withApi({auth: "admin"}, removePushDeviceController);
