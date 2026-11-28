import "server-only";
import { accountByEmail } from '@backend/models/auth.model';
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@backend/db/database.types";
import { adminClient } from "@backend/db/adminClient";
import { AppError, dbError } from "@backend/http/errors";
import { loginSchema } from "@shared/schemas/auth";
import { toCurrentUser } from "./session";
export async function login(db: SupabaseClient<Database>, input: unknown) {
  const parsed = loginSchema.parse(input);
  const email = parsed.email.trim().toLowerCase();
  const { data, error } = await accountByEmail(adminClient(), email);
  if (error) dbError(error);
  if (!data) throw new AppError("invalid_credentials", 401, "Wrong email or password.");
  if (data.deleted_at) throw new AppError("account_deleted", 403, "This account has been deleted. Contact the admin.");
  if (!data.is_active) throw new AppError("account_inactive", 403, "This account is inactive. Contact the admin to reactivate it.");
  const result = await db.auth.signInWithPassword({ email, password: parsed.password });
  if (result.error || !result.data.user) throw new AppError("invalid_credentials", 401, "Wrong email or password.");
  return toCurrentUser(data);
}
