import 'server-only';
import { withApi } from '@backend/http/handler';
import { listUsersController, createUserController, updateUserController, deleteUserController, resetUserPasswordController } from '@backend/controllers/users.controller';

export const listUsersRoute = withApi({ auth: "admin" }, listUsersController);
export const createUserRoute = withApi({ auth: "admin" }, createUserController);
export const updateUserRoute = withApi<{ id: string }>({ auth: "admin" }, updateUserController);
export const deleteUserRoute = withApi<{ id: string }>({ auth: "admin" }, deleteUserController);
export const resetUserPasswordRoute = withApi<{ id: string }>({ auth: "admin" }, resetUserPasswordController);
