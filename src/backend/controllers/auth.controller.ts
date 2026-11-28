import 'server-only';
import type { ApiAction } from '@backend/http/context';
import { login } from '@backend/auth/login';
import { toMe } from '@backend/auth/session';
import { createCookieClient } from '@backend/db/cookieClient';
import { logout } from '@backend/auth/logout';
import { changePassword } from '@backend/auth/password';

export const loginController: ApiAction = async ({ req }) => ({ user: toMe(await login(await createCookieClient(), await req.json())) });

export const logoutController: ApiAction = async () => { await logout(); };

export const changePasswordController: ApiAction = async ({ ctx, req }) => { await changePassword(ctx!, await req.json()); };

export const getMeController: ApiAction = async ({ ctx }) => toMe(ctx!.user);
