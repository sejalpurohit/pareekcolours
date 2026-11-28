import 'server-only';
import { withApi } from '@backend/http/handler';
import { listOrdersController, createOrderController, getOrderController, changeOrderStatusController, exportOrderController, listOrderProductsController, getOrderSummaryController } from '@backend/controllers/orders.controller';

export const listOrdersRoute = withApi({ auth: "user" }, listOrdersController);
export const createOrderRoute = withApi({ auth: "user" }, createOrderController);
export const getOrderRoute = withApi<{ orderId: string }>({ auth: "user" }, getOrderController);
export const changeOrderStatusRoute = withApi<{ orderId: string }>({ auth: "admin" }, changeOrderStatusController);
export const exportOrderRoute = withApi<{orderId: string}>({auth: "user"}, exportOrderController);
export const listOrderProductsRoute = withApi({ auth: "admin" }, listOrderProductsController);
export const getOrderSummaryRoute = withApi({ auth: "user" }, getOrderSummaryController);
