import { z } from 'zod';

export const emailSchema = z.string().trim().email('Enter a valid email address').max(254).transform(value => value.toLowerCase());
export const passwordSchema = z.string().min(8, 'Use at least 8 characters').max(1024, 'Password is too long');
export const loginSchema = z.object({ email: emailSchema, password: z.string().min(1, 'Password is required').max(1024) });
export const changePasswordSchema = z.object({ currentPassword: z.string().min(1, 'Current password is required'), newPassword: passwordSchema })
  .refine(value => value.currentPassword !== value.newPassword, { path: ['newPassword'], message: 'Choose a different password' });
