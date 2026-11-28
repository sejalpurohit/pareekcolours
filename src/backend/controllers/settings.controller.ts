import 'server-only';
import type { ApiAction } from '@backend/http/context';
import { getSettings, updateSettings } from '@backend/settings/settings.service';

export const getSettingsController: ApiAction = ({ctx}) => getSettings(ctx!);

export const updateSettingsController: ApiAction = async ({ctx, req}) => updateSettings(ctx!, await req.json());
