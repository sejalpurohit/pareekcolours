import type { OrderStatus } from './types';

export const ORDER_STATUSES = ['created', 'confirmed', 'in_production', 'in_transit', 'delivered', 'completed', 'cancelled'] as const satisfies readonly OrderStatus[];
export const TRACK_STATUSES = ['created', 'confirmed', 'in_production', 'in_transit', 'delivered', 'completed'] as const;
export const STATUS_LABEL: Record<OrderStatus, string> = {
  created: 'Created', confirmed: 'Confirmed', in_production: 'In production',
  in_transit: 'In transit', delivered: 'Delivered', completed: 'Completed', cancelled: 'Cancelled',
};
export const STATUS_TOKEN: Record<OrderStatus, 'created' | 'confirmed' | 'production' | 'transit' | 'delivered' | 'completed' | 'cancelled'> = {
  created: 'created', confirmed: 'confirmed', in_production: 'production',
  in_transit: 'transit', delivered: 'delivered', completed: 'completed', cancelled: 'cancelled',
};
