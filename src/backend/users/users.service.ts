import "server-only";
import type { Ctx } from "@backend/http/context";
import type { Json, UserRow } from "@backend/db/database.types";
import { adminClient } from "@backend/db/adminClient";
import { requireAdmin } from "@backend/auth/session";
import { AppError, badRequest, conflict, dbError, notFound } from "@backend/http/errors";
import type { UserListItem } from "@shared/api-types";
import type { DeliveryAddress } from "@shared/types";
import { createUserSchema, updateUserSchema, resetPasswordSchema, type CreateUserInput, type UpdateUserInput, type UserStatusFilter } from "@shared/schemas/user";
import { countOrders, dealerAssignments, managedUser, userRows, userIdByEmail, saveManagedProfile, softDeleteUserRow } from "@backend/models/users.model";

function view(row: UserRow, orderCount: number, assignedDealerIds: string[] = []): UserListItem {
  if (row.role === "admin") throw new Error("Cannot expose an admin as a managed user");
  return {
    id: row.id, email: row.email, fullName: row.full_name, role: row.role, details: row.details,
    companyName: row.company_name, gstNumber: row.gst_number, mobileNumber: row.mobile_number,
    address: row.address as DeliveryAddress | null, employeeCode: row.employee_code,
    joiningDate: row.joining_date, isActive: row.is_active, assignedDealerIds,
    createdAt: row.created_at, deletedAt: row.deleted_at, orderCount,
  };
}
export async function listUsers(ctx: Ctx, q: { role?: "dealer" | "salesman"; search?: string; includeDeleted?: boolean; status?: UserStatusFilter } = {}): Promise<UserListItem[]> {
  await requireAdmin(ctx);
  const search = q.search?.trim().toLowerCase() ?? "";
  const rows = (await userRows(ctx, q)).filter(row => !search || [row.full_name, row.email, row.details, row.company_name, row.mobile_number, row.employee_code].some(value => value?.toLowerCase().includes(search)));
  const assignments = rows.some(row => row.role === "salesman") ? await dealerAssignments(ctx) : new Map<string, string[]>();
  const users: UserListItem[] = [];
  // Bound concurrent count requests even when the dealer dropdown contains many accounts.
  for (let offset = 0; offset < rows.length; offset += 25) {
    users.push(...await Promise.all(rows.slice(offset, offset + 25).map(async row => view(row, await countOrders(ctx, row.id), assignments.get(row.id)))));
  }
  return users;
}

function profilePatch(input: CreateUserInput | UpdateUserInput): { [key: string]: Json | undefined } {
  const profile: { [key: string]: Json | undefined } = {};
  if (input.fullName !== undefined) profile.full_name = input.fullName;
  if (input.email !== undefined) profile.email = input.email;
  if (input.details !== undefined) profile.details = input.details || null;
  if (input.companyName !== undefined) profile.company_name = input.companyName;
  if (input.gstNumber !== undefined) profile.gst_number = input.gstNumber;
  if (input.mobileNumber !== undefined) profile.mobile_number = input.mobileNumber;
  if (input.address !== undefined) profile.address = input.address ? { ...input.address } : null;
  if (input.employeeCode !== undefined) profile.employee_code = input.employeeCode;
  if (input.joiningDate !== undefined) profile.joining_date = input.joiningDate;
  if (input.isActive !== undefined) profile.is_active = input.isActive;
  return profile;
}
function checkRoleFields(role: UserRow["role"], input: UpdateUserInput) {
  if (role === "dealer" && (input.employeeCode || input.joiningDate || input.assignedDealerIds?.length)) {
    throw badRequest("Employee details and dealer assignments are for salespeople only.");
  }
  if (role === "salesman" && (input.companyName || input.gstNumber)) {
    throw badRequest("Company and GST details are for dealers only.");
  }
}
function saveError(error: { code?: string; message: string }): never {
  if (error.message.includes("user_not_found")) throw notFound("User not found");
  if (error.message.includes("invalid_dealer_assignment")) throw badRequest("One or more assigned dealers are no longer available. Remove them or choose another dealer.", { assignedDealerIds: "Choose dealers that have not been deleted" });
  if (error.message.includes("managed_role_required")) throw badRequest("Only dealer and salesperson profiles can be managed here.");
  if (error.code === "23505") throw conflict("email_taken", "This email address is already in use.");
  dbError(error);
}
async function saveProfile(db: ReturnType<typeof adminClient>, id: string, profile: Json, dealerIds?: string[]): Promise<UserRow> {
  const { data, error } = await saveManagedProfile(db, { p_user_id: id, p_profile: profile, p_dealer_ids: dealerIds ?? null });
  if (error) saveError(error);
  if (!data) throw new Error("Account save did not return the profile");
  return data;
}
async function assignmentsFor(ctx: Ctx, user: UserRow): Promise<string[]> {
  return user.role === "salesman" ? (await dealerAssignments(ctx, user.id)).get(user.id) ?? [] : [];
}
export async function createUser(ctx: Ctx, input: unknown): Promise<UserListItem> {
  await requireAdmin(ctx);
  const parsed = createUserSchema.parse(input);
  const db = adminClient();
  const { data: exists, error: lookupError } = await userIdByEmail(db, parsed.email);
  if (lookupError) dbError(lookupError);
  if (exists) throw conflict("email_taken", "This email address is already in use.");
  const { data: auth, error: authError } = await db.auth.admin.createUser({ email: parsed.email, password: parsed.password, email_confirm: true });
  if (authError || !auth.user) {
    if (authError?.code === "email_exists" || authError?.code === "email_already_exists") throw conflict("email_taken", "This email address is already in use.");
    throw badRequest("The account could not be created. Please check the details.");
  }
  let row: UserRow;
  try {
    row = await saveProfile(db, auth.user.id, { ...profilePatch(parsed), role: parsed.role }, parsed.assignedDealerIds);
  } catch (error) {
    const { error: cleanupError } = await db.auth.admin.deleteUser(auth.user.id);
    if (cleanupError) console.error("Account creation cleanup failed", auth.user.id);
    throw error;
  }
  return view(row, 0, parsed.assignedDealerIds ?? []);
}
export async function updateUser(ctx: Ctx, id: string, input: unknown): Promise<UserListItem> {
  await requireAdmin(ctx);
  const existing = await managedUser(ctx, id);
  const patch = updateUserSchema.parse(input);
  checkRoleFields(existing.role, patch);
  const db = adminClient();
  const emailChanged = patch.email !== undefined && patch.email !== existing.email;
  if (emailChanged) {
    const { data: duplicate, error } = await userIdByEmail(db, patch.email!, id);
    if (error) dbError(error);
    if (duplicate) throw conflict("email_taken", "This email address is already in use.");
    const { error: authError } = await db.auth.admin.updateUserById(id, { email: patch.email, email_confirm: true });
    if (authError) throw badRequest("The email address could not be updated.");
  }
  const profile = profilePatch(patch);
  let row = existing;
  try {
    if (Object.keys(profile).length || patch.assignedDealerIds !== undefined) {
      row = await saveProfile(db, id, profile, patch.assignedDealerIds);
    }
  } catch (error) {
    if (emailChanged) {
      const { error: rollbackError } = await db.auth.admin.updateUserById(id, { email: existing.email, email_confirm: true });
      if (rollbackError) console.error("Account email rollback failed", id);
    }
    throw error;
  }
  // Auth passwords cannot participate in the database transaction. Save them last
  // so a rejected profile never changes a password, and report any partial success.
  if (patch.password !== undefined) {
    const { error } = await db.auth.admin.updateUserById(id, { password: patch.password });
    if (error) throw new AppError("password_update_failed", 400, "Profile saved, but the password could not be updated. Try again or use Reset password.");
  }
  return view(row, await countOrders(ctx, id), patch.assignedDealerIds ?? await assignmentsFor(ctx, row));
}
export async function resetUserPassword(ctx: Ctx, id: string, newPassword: string): Promise<void> {
  await requireAdmin(ctx); await managedUser(ctx, id); resetPasswordSchema.parse({ newPassword });
  const { error } = await adminClient().auth.admin.updateUserById(id, { password: newPassword });
  if (error) throw badRequest("The password could not be reset. Please try again.");
}
export async function deleteUser(ctx: Ctx, id: string): Promise<void> {
  await requireAdmin(ctx); await managedUser(ctx, id); const db = adminClient();
  // The database flag immediately revokes application access, including live sessions.
  const { error } = await softDeleteUserRow(db, id, new Date().toISOString());
  if (error) dbError(error);
  const { error: banError } = await db.auth.admin.updateUserById(id, { ban_duration: "876000h" });
  if (banError) console.error("Account deleted; Auth ban could not be applied", id);
}
