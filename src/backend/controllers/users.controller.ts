import 'server-only';
import type { ApiAction } from '@backend/http/context';
import { z } from 'zod';
import { listUsers, createUser, updateUser, deleteUser, resetUserPassword } from '@backend/users/users.service';
import { resetPasswordSchema } from '@shared/schemas/user';

export const listUsersController: ApiAction = async ({ req, ctx }) => {
  const q = new URL(req.url).searchParams;
  const role = z.enum(["dealer", "salesman"]).optional().parse(q.get("role") || undefined);
  const status = z.enum(["active", "inactive", "all"]).optional().parse(q.get("status") || undefined);
  return { users: await listUsers(ctx!, { role, status, search: q.get("search") || undefined, includeDeleted: q.get("all") === "true" || q.get("includeDeleted") === "true" }) };
};

export const createUserController: ApiAction = async ({ req, ctx }) => Response.json({ user: await createUser(ctx!, await req.json()) }, { status: 201 });

export const updateUserController: ApiAction<{ id: string }> = async ({ req, ctx, params }) => ({ user: await updateUser(ctx!, params.id, await req.json()) });

export const deleteUserController: ApiAction<{ id: string }> = async ({ ctx, params }) => { await deleteUser(ctx!, params.id); };

export const resetUserPasswordController: ApiAction<{ id: string }> = async ({ req, ctx, params }) => { const body = resetPasswordSchema.parse(await req.json()); await resetUserPassword(ctx!, params.id, body.newPassword); };
