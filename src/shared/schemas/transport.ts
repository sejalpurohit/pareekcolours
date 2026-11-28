import { z } from 'zod';

const name = z.string().trim().transform(value => value.replace(/\s+/g, ' '))
  .pipe(z.string().min(1, 'Transport name is required').max(100, 'Use at most 100 characters'));
const contactPerson = z.string().trim().max(100, 'Use at most 100 characters').transform(value => value || null).nullable().optional();
const phone = z.preprocess(value => typeof value === 'string' && !value.trim() ? null : value,
  z.string().trim().max(30, 'Use at most 30 characters').regex(/^\+?[0-9 ()-]+$/, 'Use digits, spaces, brackets or hyphens, with an optional leading +')
    .refine(value => { const count = value.replace(/[^0-9]/g, '').length; return count >= 7 && count <= 15; }, 'Enter a phone number with 7–15 digits').nullable().optional());
export const createTransportSchema = z.object({ name, contactPerson, phone, isActive: z.boolean().default(true) });
export const updateTransportSchema = z.object({ name: name.optional(), contactPerson, phone, isActive: z.boolean().optional() })
  .refine(value => Object.values(value).some(field => field !== undefined), 'Choose transport details to update');
export const transportListQuerySchema = z.object({
  search: z.string().trim().max(100, 'Use at most 100 characters').optional(),
  status: z.enum(['active', 'inactive', 'all']).default('all'),
});
export type CreateTransportInput = z.infer<typeof createTransportSchema>;
export type UpdateTransportInput = z.infer<typeof updateTransportSchema>;
export type TransportListQuery = z.infer<typeof transportListQuerySchema>;
