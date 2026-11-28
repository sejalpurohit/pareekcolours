import "server-only";
import { ZodError } from "zod";
import { issuesToFieldErrors } from "@shared/validation";
import { loadSession } from "@backend/auth/session";
import type { ApiAction } from "./context";
import { AppError, forbidden } from "./errors";
type Params = Record<string, string>;
export function withApi<P extends Params = Record<string, never>>(
  opts: { auth: "none" | "user" | "admin"; skipOriginCheck?: boolean },
  fn: ApiAction<P>,
) {
  return async (req: Request, rc: { params: Promise<P> }): Promise<Response> => {
    try {
      if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && !opts.skipOriginCheck) {
        const allowed = process.env.APP_BASE_URL;
        if (!allowed || req.headers.get("origin") !== new URL(allowed).origin) throw forbidden("This request came from an untrusted page. Refresh the app and try again.");
      }
      const ctx = opts.auth === "none" ? null : await loadSession();
      if (opts.auth !== "none" && !ctx) throw new AppError("unauthorized", 401, "Please log in to continue.");
      if (opts.auth === "admin" && ctx?.user.role !== "admin") throw forbidden();
      const result = await fn({ req, ctx, params: await rc.params });
      const response = result instanceof Response ? result : result === undefined ? new Response(null, { status: 204 }) : Response.json(result);
      response.headers.set("Cache-Control", "no-store");
      return response;
    } catch (error) {
      let failure: AppError;
      if (error instanceof ZodError) failure = new AppError("invalid_input", 400, "Please check the highlighted details.", issuesToFieldErrors(error.issues));
      else if (error instanceof AppError) failure = error;
      else if (error instanceof SyntaxError) failure = new AppError("invalid_input", 400, "The request could not be read. Please try again.");
      else { console.error("API request failed", error instanceof Error ? error.message : "Unexpected error"); failure = new AppError("server_error", 500, "Something went wrong. Please try again."); }
      return Response.json({ error: { code: failure.code, message: failure.message, ...(failure.fields ? { fields: failure.fields } : {}) } }, { status: failure.status, headers: { "Cache-Control": "no-store" } });
    }
  };
}
