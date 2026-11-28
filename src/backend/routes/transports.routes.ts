import 'server-only';
import { withApi } from '@backend/http/handler';
import { listTransportsController, createTransportController, updateTransportController, deleteTransportController, listTransportOptionsController } from '@backend/controllers/transports.controller';

export const listTransportsRoute = withApi({ auth: "admin" }, listTransportsController);
export const createTransportRoute = withApi({ auth: "admin" }, createTransportController);
export const updateTransportRoute = withApi<{ id: string }>({ auth: "admin" }, updateTransportController);
export const deleteTransportRoute = withApi<{ id: string }>({ auth: "admin" }, deleteTransportController);
export const listTransportOptionsRoute = withApi({ auth: "user" }, listTransportOptionsController);
