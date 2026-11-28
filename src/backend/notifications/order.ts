import "server-only";
import { orderRow } from '@backend/models/orders.model';
import { notificationOrderRows } from '@backend/models/notifications.model';
import { adminClient } from "@backend/db/adminClient";
import { dbError, notFound } from "@backend/http/errors";
import type { OrderDetail } from "@shared/api-types";
import { toOrderItem, toOrderSnapshot } from "@backend/orders/orders.mapper";
export async function loadNotificationOrder(orderId: string): Promise<OrderDetail> {
  const db = adminClient();
  const {data: order, error} = await orderRow(db, orderId);
  if (error) dbError(error);
  if (!order) throw notFound("Order not found");
  const [person, items] = await notificationOrderRows(db, orderId, order.placed_by);
  if (person.error) dbError(person.error); if (items.error) dbError(items.error);
  return {...toOrderSnapshot(order), orderId,
    placedBy: {id: person.data!.id, fullName: person.data!.full_name, role: person.data!.role, details: person.data!.details},
    statusChangedBy: null,
    items: (items.data ?? []).map(toOrderItem),
  };
}
