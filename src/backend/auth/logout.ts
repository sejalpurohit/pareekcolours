import "server-only";
import { createCookieClient } from "@backend/db/cookieClient";
import { AppError } from "@backend/http/errors";
export async function logout(): Promise<void> {
  const db = await createCookieClient();
  const { error } = await db.auth.signOut({ scope: "local" });
  if (error) throw new AppError("logout_failed", 500, "Could not log out. Please try again.");
}
