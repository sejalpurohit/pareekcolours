import "server-only";
export class AppError extends Error {
  constructor(public code: string, public status: number, message: string, public fields?: Record<string, string>) { super(message); this.name = "AppError"; }
}
export const notFound = (message = "Order not found") => new AppError("not_found", 404, message);
export const forbidden = (message = "You are not allowed to do this.") => new AppError("forbidden", 403, message);
export const conflict = (code: string, message: string) => new AppError(code, 409, message);
export const badRequest = (message: string, fields?: Record<string, string>) => new AppError("invalid_input", 400, message, fields);
export function dbError(error: { code?: string; message: string }): never {
  if (error.code === "42501") throw forbidden();
  if (error.code === "23505") throw conflict("duplicate", "This name is already in use.");
  if (["23514", "22P02", "22023"].includes(error.code || "")) throw badRequest("Some details are invalid. Please check and try again.");
  throw new Error(`Database request failed (${error.code ?? "unknown"})`);
}
