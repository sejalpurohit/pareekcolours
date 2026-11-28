import 'server-only';
import { withApi } from '@backend/http/handler';
import { getInboxController, markNotificationsSeenController } from '@backend/controllers/notifications.controller';

export const getInboxRoute = withApi({auth: "admin"}, getInboxController);
export const markNotificationsSeenRoute = withApi({auth: "admin"}, markNotificationsSeenController);
