import "server-only";
import { z } from "zod";

const required = z.string().min(1);
export const whatsappApiConfigSchema = z.object({
  WHATSAPP_API_BASE_URL: z.string().url().refine(value => {
    try {
      const url = new URL(value);
      return url.protocol === "https:" && !url.username && !url.password && url.pathname === "/" && !url.search && !url.hash;
    } catch { return false; }
  }, "Use an HTTPS origin without credentials, a path, query or fragment").transform(value => new URL(value).origin),
  WHATSAPP_API_VERSION: z.string().regex(/^v\d+\.\d+$/, "Use a Graph API version such as vN.N"),
  WHATSAPP_TEMPLATE_LANGUAGE: z.string().regex(/^[a-z]{2,3}(?:_[A-Z]{2})?$/, "Use a WhatsApp language code"),
});
const schema = whatsappApiConfigSchema.extend({
  APP_BASE_URL: z.string().url(), SUPABASE_URL: z.string().url(),
  SUPABASE_PUBLISHABLE_KEY: required, SUPABASE_SECRET_KEY: required,
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: required, VAPID_PRIVATE_KEY: required, VAPID_SUBJECT: required,
  // Fail closed: a missing switch must never enable real messages.
  WHATSAPP_DRY_RUN: z.enum(["true", "false"]).default("true").transform(v => v === "true"),
  WHATSAPP_TOKEN: z.string().optional(), WHATSAPP_PHONE_NUMBER_ID: z.string().optional(),
  META_APP_SECRET: z.string().optional(), WHATSAPP_VERIFY_TOKEN: z.string().optional(),
  WHATSAPP_TEMPLATE_NAME: required,
});
export type Env = z.infer<typeof schema>;
let cached: Env | undefined;
export function getEnv(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) throw new Error(`Invalid or missing environment variables: ${parsed.error.issues.map(i => i.path.join(".")).join(", ")}`);
  const env = parsed.data;
  if (!env.WHATSAPP_DRY_RUN) {
    const names = ["WHATSAPP_TOKEN", "WHATSAPP_PHONE_NUMBER_ID", "META_APP_SECRET", "WHATSAPP_VERIFY_TOKEN"] as const;
    const missing = names.filter(name => !env[name]);
    if (missing.length) throw new Error(`Missing environment variables: ${missing.join(", ")}`);
  }
  cached = env;
  return env;
}
