import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getEnv } from "@backend/config/env";
import type { Database } from "./database.types";
export function adminClient() {
  const env = getEnv();
  return createClient<Database>(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
}
