import { z } from 'zod';
import { emailSchema, passwordSchema } from './auth';
import { deliveryAddressSchema } from './order';

const fullName = z.string().trim().min(1, 'Name is required').max(100, 'Use at most 100 characters');
const details = z.string().trim().max(200, 'Use at most 200 characters').optional();
const optionalText = (max: number) => z.string().trim().max(max, `Use at most ${max} characters`).transform(value => value || null).nullable().optional();
const blankToNull = (value: unknown) => typeof value === 'string' && !value.trim() ? null : value;
const gstNumber = z.preprocess(blankToNull, z.string().trim().toUpperCase().regex(/^[0-9A-Z]{15}$/, 'Enter a 15-character GST number').nullable().optional());
const mobileNumber = z.preprocess(blankToNull, z.string().trim().regex(/^[0-9]{10}$/, 'Enter a 10-digit mobile number').nullable().optional());
const joiningDate = z.preprocess(blankToNull, z.iso.date('Enter a valid joining date').nullable().optional());

export const profileAddressSchema = z.preprocess(value => {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const address = value as Record<string, unknown>;
    if (['line1', 'line2', 'pincode', 'city', 'state'].every(key => typeof address[key] === 'string' && !address[key].trim()) && (!address.country || address.country === 'IN')) return null;
  }
  return value;
}, deliveryAddressSchema.nullable().optional());

const profileFields = {
  companyName: optionalText(200),
  gstNumber,
  mobileNumber,
  address: profileAddressSchema,
  employeeCode: optionalText(50),
  joiningDate,
  assignedDealerIds: z.array(z.uuid('Choose a valid dealer')).max(10000, 'Choose at most 10000 dealers')
    .refine(ids => new Set(ids).size === ids.length, 'Each dealer can only be selected once').optional(),
};
export const createUserSchema = z.object({
  fullName, email: emailSchema, role: z.enum(['dealer', 'salesman']), details,
  ...profileFields, password: passwordSchema, isActive: z.boolean().default(true),
}).superRefine((profile, ctx) => {
  if (profile.role === 'dealer') {
    if (profile.employeeCode) ctx.addIssue({ code: 'custom', path: ['employeeCode'], message: 'Employee code is for salespeople only' });
    if (profile.joiningDate) ctx.addIssue({ code: 'custom', path: ['joiningDate'], message: 'Joining date is for salespeople only' });
    if (profile.assignedDealerIds?.length) ctx.addIssue({ code: 'custom', path: ['assignedDealerIds'], message: 'Dealers can only be assigned to salespeople' });
  } else {
    if (profile.companyName) ctx.addIssue({ code: 'custom', path: ['companyName'], message: 'Company name is for dealers only' });
    if (profile.gstNumber) ctx.addIssue({ code: 'custom', path: ['gstNumber'], message: 'GST number is for dealers only' });
  }
});
export const updateUserSchema = z.object({
  fullName: fullName.optional(), email: emailSchema.optional(), details, ...profileFields,
  password: z.preprocess(value => value === '' ? undefined : value, passwordSchema.optional()),
  isActive: z.boolean().optional(),
});
export const resetPasswordSchema = z.object({ newPassword: passwordSchema });
export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type UserStatusFilter = 'active' | 'inactive' | 'all';
