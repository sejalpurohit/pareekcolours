import "server-only";
import type { OrderItemRow, OrderRow } from "@backend/db/database.types";
import type { OrderDetail } from "@shared/api-types";
import type { OrderItem } from "@shared/types";
import { deliveryAddressSchema } from "@shared/schemas/order";

type SnapshotRow = Pick<OrderRow, "order_id" | "created_at" | "status" | "delivery_type" | "delivery_address" | "transport_id" | "transport_name" | "remark" | "status_changed_at">;
type OrderSnapshot = Pick<OrderDetail, "orderId" | "createdAt" | "status" | "deliveryType" | "deliveryAddress" | "transport" | "remark" | "statusChangedAt">;
type ItemRow = Pick<OrderItemRow, "product" | "quality" | "shade" | "pack_size" | "quantity">;

// Detail, exports and notifications must all use the saved destination and transport name.
export function toOrderSnapshot(order: SnapshotRow): OrderSnapshot {
  return {
    orderId: order.order_id,
    createdAt: order.created_at,
    status: order.status,
    deliveryType: order.delivery_type,
    deliveryAddress: order.delivery_address == null ? null : deliveryAddressSchema.parse(order.delivery_address),
    transport: order.transport_id && order.transport_name ? { id: order.transport_id, name: order.transport_name } : null,
    remark: order.remark,
    statusChangedAt: order.status_changed_at,
  };
}

export function toOrderItem(item: ItemRow): OrderItem {
  return { product: item.product, quality: item.quality ?? null, shade: item.shade, packSize: item.pack_size, quantity: item.quantity };
}
