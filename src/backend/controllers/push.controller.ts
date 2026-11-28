import 'server-only';
import type { ApiAction } from '@backend/http/context';
import { z } from 'zod';
import { addPushDevice, removePushDevice } from '@backend/notifications/push';
import { pushSubscriptionSchema } from '@shared/schemas/settings';

export const addPushDeviceController: ApiAction = async ({ctx, req}) => addPushDevice(ctx!, pushSubscriptionSchema.parse(await req.json()).subscription);

export const removePushDeviceController: ApiAction = async ({ctx, req}) => removePushDevice(ctx!, z.object({endpoint: z.string().url().max(2048)}).parse(await req.json()).endpoint);
