import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getEnv } from "@backend/config/env";
import type { Ctx } from "@backend/http/context";
import { badRequest } from "@backend/http/errors";
import { changePasswordSchema } from "@shared/schemas/auth";
import { requireActive } from "./session";
export async function changePassword(ctx: Ctx, input: unknown) {
  await requireActive(ctx);
  const parsed = changePasswordSchema.parse(input); const env = getEnv();
  if (parsed.currentPassword === parsed.newPassword) throw badRequest("Choose a password different from your current password.", { newPassword: "Must be different from current password" });
  const verifier = createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await verifier.auth.signInWithPassword({ email: ctx.user.email, password: parsed.currentPassword });
  if (error) throw badRequest("Your current password is incorrect.", { currentPassword: "Incorrect password" });
  await verifier.auth.signOut({ scope: "local" });
  const { error: updateError } = await ctx.db.auth.updateUser({ password: parsed.newPassword });
  if (updateError) throw badRequest("The password could not be changed. Please try again.");
}
