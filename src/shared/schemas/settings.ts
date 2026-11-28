import { z } from 'zod';
export const settingsPatchSchema = z.object({
  whatsappMode: z.enum(['off', 'free_only', 'always']).optional(),
  adminWhatsappNumber: z.string().trim().max(40).nullable().optional(),
  adminOptedIn: z.boolean().optional(),
});
export const pushSubscriptionSchema = z.object({ subscription: z.object({
  endpoint: z.string().url().max(2048).refine(value => value.startsWith('https://'), 'Push endpoint must use HTTPS'),
  keys: z.object({ p256dh: z.string().min(1).max(1024), auth: z.string().min(1).max(1024) }),
}) });
export type SettingsPatch = z.infer<typeof settingsPatchSchema>;
