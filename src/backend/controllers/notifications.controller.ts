import 'server-only';
import type { ApiAction } from '@backend/http/context';
import { getInbox, markSeen } from '@backend/notifications/inbox.service';

export const getInboxController: ApiAction = ({ctx}) => getInbox(ctx!);

export const markNotificationsSeenController: ApiAction = ({ctx}) => markSeen(ctx!);
