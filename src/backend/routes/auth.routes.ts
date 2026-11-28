import 'server-only';
import { withApi } from '@backend/http/handler';
import { loginController, logoutController, changePasswordController, getMeController } from '@backend/controllers/auth.controller';

export const loginRoute = withApi({ auth: "none" }, loginController);
export const logoutRoute = withApi({ auth: "none" }, logoutController);
export const changePasswordRoute = withApi({ auth: "user" }, changePasswordController);
export const getMeRoute = withApi({ auth: "user" }, getMeController);
