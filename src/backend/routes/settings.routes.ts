import 'server-only';
import { withApi } from '@backend/http/handler';
import { getSettingsController, updateSettingsController } from '@backend/controllers/settings.controller';

export const getSettingsRoute = withApi({auth: "admin"}, getSettingsController);
export const updateSettingsRoute = withApi({auth: "admin"}, updateSettingsController);
