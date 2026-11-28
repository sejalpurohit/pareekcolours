import 'server-only';

// Public HTTP entry points. Next.js owns server startup and maps these handlers
// to URLs through the thin src/app/api/**/route.ts adapters.
export { lookupPincodeRoute } from './routes/address.routes';
export { loginRoute, logoutRoute, changePasswordRoute, getMeRoute } from './routes/auth.routes';
export { listCatalogRoute, addCatalogItemRoute, deleteCatalogItemRoute, updateCatalogItemRoute } from './routes/catalog.routes';
export { exportDataRoute } from './routes/exports.routes';
export { getInboxRoute, markNotificationsSeenRoute } from './routes/notifications.routes';
export { listOrdersRoute, createOrderRoute, getOrderRoute, changeOrderStatusRoute, exportOrderRoute, listOrderProductsRoute, getOrderSummaryRoute } from './routes/orders.routes';
export { getProductionDataRoute, exportProductionDataRoute } from './routes/production.routes';
export { addPushDeviceRoute, removePushDeviceRoute } from './routes/push.routes';
export { getSettingsRoute, updateSettingsRoute } from './routes/settings.routes';
export { listTransportsRoute, createTransportRoute, updateTransportRoute, deleteTransportRoute, listTransportOptionsRoute } from './routes/transports.routes';
export { listUsersRoute, createUserRoute, updateUserRoute, deleteUserRoute, resetUserPasswordRoute } from './routes/users.routes';
export { verifyWhatsAppWebhookRoute, handleWhatsAppWebhookRoute } from './routes/whatsapp.routes';
