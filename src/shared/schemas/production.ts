import { z } from 'zod';
import { ORDER_STATUSES } from '../order-status';
import type { OrderStatus } from '../types';

export const PENDING_PRODUCTION_STATUSES = ['created', 'confirmed', 'in_production'] as const satisfies readonly OrderStatus[];
export const PRODUCTION_STATUSES = ['pending', 'all', ...ORDER_STATUSES] as const;
const optionalQuery = (value: unknown) => value === '' || value === null ? undefined : value;
const name = z.string().trim().min(1, 'Choose a value').max(100, 'Use at most 100 characters');
const date = z.string().refine(value => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000-')) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}, 'Choose a valid date');

export const productionQuerySchema = z.object({
  product: z.preprocess(optionalQuery, name.optional()),
  quality: z.preprocess(optionalQuery, name.optional()),
  noQuality: z.preprocess(optionalQuery, z.literal('true').optional()),
  status: z.preprocess(optionalQuery, z.enum(PRODUCTION_STATUSES).default('pending')),
  from: z.preprocess(optionalQuery, date.optional()),
  to: z.preprocess(optionalQuery, date.optional()),
  search: z.preprocess(optionalQuery, z.string().trim().max(100, 'Use at most 100 characters').optional()),
}).superRefine((query, ctx) => {
  if ((query.quality || query.noQuality) && !query.product) {
    ctx.addIssue({ code: 'custom', path: ['product'], message: 'Choose a product before filtering by quality' });
  }
  if (query.quality && query.noQuality) {
    ctx.addIssue({ code: 'custom', path: ['quality'], message: 'Choose a quality or no quality, not both' });
  }
  if (query.from && query.to && query.from > query.to) {
    ctx.addIssue({ code: 'custom', path: ['to'], message: 'The end date must be on or after the start date' });
  }
});

export type ProductionQuery = z.infer<typeof productionQuerySchema>;
