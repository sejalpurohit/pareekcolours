import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@backend/db/database.types";
import type { Role } from "@shared/types";
export interface CurrentUser { id: string; email: string; fullName: string; role: Role; details: string | null }
export interface Ctx { db: SupabaseClient<Database>; user: CurrentUser }

export type ApiAction<P extends Record<string, string> = Record<string, never>> = (args: {
  req: Request;
  ctx: Ctx | null;
  params: P;
}) => Promise<Response | object | void>;
