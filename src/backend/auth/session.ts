import "server-only";
import { accountById, accountAccess } from '@backend/models/auth.model';
import { createCookieClient } from "@backend/db/cookieClient";
import type { UserRow } from "@backend/db/database.types";
import type { Ctx, CurrentUser } from "@backend/http/context";
import { AppError, forbidden, dbError } from "@backend/http/errors";
import type { Me } from "@shared/api-types";
export function toCurrentUser(row: UserRow): CurrentUser { return { id: row.id, email: row.email, fullName: row.full_name, role: row.role, details: row.details }; }
export function toMe(user: CurrentUser): Me { return { ...user }; }
export async function loadSession(): Promise<Ctx | null> {
  const db = await createCookieClient();
  const { data: { user }, error } = await db.auth.getUser();
  if (error || !user) return null;
  const { data: profile, error: profileError } = await accountById(db, user.id);
  if (profileError) dbError(profileError);
  if (!profile) return null;
  if (profile.deleted_at) throw new AppError("account_deleted", 403, "This account has been deleted. Contact the admin.");
  if (!profile.is_active) throw new AppError("account_inactive", 403, "This account is inactive. Contact the admin to reactivate it.");
  return { db, user: toCurrentUser(profile) };
}
export async function requireActive(ctx: Ctx): Promise<void> {
  const { data, error } = await accountAccess(ctx.db, ctx.user.id);
  if (error) dbError(error);
  if (!data || data.deleted_at) throw new AppError("account_deleted", 403, "This account has been deleted. Contact the admin.");
  if (!data.is_active) throw new AppError("account_inactive", 403, "This account is inactive. Contact the admin to reactivate it.");
  if (data.role !== ctx.user.role) throw forbidden();
}
export async function requireAdmin(ctx: Ctx): Promise<void> {
  if (ctx.user.role !== "admin") throw forbidden();
  await requireActive(ctx);
}
