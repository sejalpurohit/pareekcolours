import { z } from 'zod';
import { ORDER_STATUSES } from '../order-status';
import { DELIVERY_TYPES } from '../delivery-type';
import { INDIA_STATES } from '../india-address';

export const deliveryAddressSchema = z.object({
  line1: z.string().trim().min(1, 'Enter address line 1').max(200, 'Use at most 200 characters'),
  line2: z.string().trim().max(200, 'Use at most 200 characters').default(''),
  pincode: z.string().trim().regex(/^[1-9][0-9]{5}$/, 'Enter a valid 6-digit Indian PIN code'),
  city: z.string().trim().min(1, 'Enter a city or town').max(100, 'Use at most 100 characters'),
  state: z.string().trim().pipe(z.enum(INDIA_STATES, { error: 'Choose a state or union territory' })),
  country: z.literal('IN').default('IN'),
});

const itemName = z.string().trim().min(1, 'Choose an item').max(100);
export const orderItemSchema = z.object({
  product: itemName,
  quality: itemName.nullable().optional().transform(value => value ?? null),
  shade: itemName.nullable().optional().transform(value => value ?? null),
  packSize: itemName,
  quantity: z.number().int('Enter a whole number').min(1, 'Must be at least 1').max(100000, 'Must be at most 100000'),
});
export const newOrderSchema = z.object({
  deliveryType: z.enum(DELIVERY_TYPES),
  transportId: z.uuid('Choose a valid transport').nullable().default(null),
  deliveryAddress: deliveryAddressSchema.nullable().default(null),
  remark: z.string().trim().max(1000, 'Use at most 1000 characters').optional(),
  items: z.array(orderItemSchema).min(1, 'Add at least one shade').max(200, 'Use at most 200 shade lines'),
}).superRefine((order, ctx) => {
  if (order.deliveryType === 'transport' && order.transportId === null) {
    ctx.addIssue({ code: 'custom', path: ['transportId'], message: 'Choose a transport' });
  }
  if (order.deliveryType === 'direct_delivery' && order.transportId !== null) {
    ctx.addIssue({ code: 'custom', path: ['transportId'], message: 'Direct delivery cannot use a transport' });
  }
});
const optionalQuery = (value: unknown) => value === '' || value === null ? undefined : value;
export const orderListQuerySchema = z.object({
  status: z.preprocess(optionalQuery, z.enum(ORDER_STATUSES).optional()),
  placedBy: z.preprocess(optionalQuery, z.string().uuid('Invalid person').optional()),
  product: z.preprocess(optionalQuery, z.string().trim().min(1, 'Choose a product').max(100, 'Use at most 100 characters').optional()),
  quality: z.preprocess(optionalQuery, z.string().trim().min(1, 'Choose a quality').max(100, 'Use at most 100 characters').optional()),
  noQuality: z.preprocess(optionalQuery, z.literal('true').optional()),
  search: z.preprocess(optionalQuery, z.string().trim().max(100).optional()),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(20),
}).superRefine((query, ctx) => {
  if ((query.quality || query.noQuality) && !query.product) {
    ctx.addIssue({ code: 'custom', path: ['product'], message: 'Choose a product before filtering by quality' });
  }
  if (query.quality && query.noQuality) {
    ctx.addIssue({ code: 'custom', path: ['quality'], message: 'Choose a quality or no quality, not both' });
  }
});
export const statusChangeSchema = z.object({ status: z.enum(ORDER_STATUSES) });
export type NewOrderInput = z.infer<typeof newOrderSchema>;
export type OrderListQuery = z.infer<typeof orderListQuerySchema>;
