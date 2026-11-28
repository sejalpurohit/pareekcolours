import 'server-only';
import type { ApiAction } from '@backend/http/context';
import { after } from 'next/server';
import { listOrders, createOrder, getOrder, changeStatus, listOrderProducts, orderSummary } from '@backend/orders/orders.service';
import { orderListQuerySchema, statusChangeSchema } from '@shared/schemas/order';
import { notifyNewOrder } from '@backend/notifications/notifyNewOrder';
import { buildOrderWorkbook, xlsxResponse } from '@backend/export/excelExport';

export const listOrdersController: ApiAction = async ({ req, ctx }) => listOrders(ctx!, orderListQuerySchema.parse(Object.fromEntries(new URL(req.url).searchParams)));

export const createOrderController: ApiAction = async ({ req, ctx }) => {
  const order = await createOrder(ctx!, await req.json());
  after(async () => { try { await notifyNewOrder(order.orderId); } catch { console.error("New-order alert failed", order.orderId); } });
  return Response.json(order, { status: 201 });
};

export const getOrderController: ApiAction<{ orderId: string }> = async ({ ctx, params }) => getOrder(ctx!, params.orderId);

export const changeOrderStatusController: ApiAction<{ orderId: string }> = async ({ req, ctx, params }) => changeStatus(ctx!, params.orderId, statusChangeSchema.parse(await req.json()).status);

export const exportOrderController: ApiAction<{orderId: string}> = async ({ctx, params}) => xlsxResponse(await buildOrderWorkbook(await getOrder(ctx!, params.orderId)), `${params.orderId}.xlsx`);

export const listOrderProductsController: ApiAction = async ({ ctx, req }) => {
  const product = new URL(req.url).searchParams.get("product") || undefined;
  return listOrderProducts(ctx!, product);
};

export const getOrderSummaryController: ApiAction = async ({ ctx }) => orderSummary(ctx!);
