import type { DeliveryType } from './types';
export const DELIVERY_LABEL: Record<DeliveryType, string> = { direct_delivery: 'Direct delivery', transport: 'Transport' };
export const DELIVERY_TYPES = ['direct_delivery', 'transport'] as const;
