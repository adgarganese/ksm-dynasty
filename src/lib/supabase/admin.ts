import { createClient as createSupabaseClient } from "@supabase/supabase-js";

import {
  getServiceRoleKey,
  getSupabaseAnonKey,
  getSupabaseUrl,
} from "@/lib/env";
import type { Database } from "@/lib/supabase/types";

/** Server-only client. Never import this into Client Components. */
export function createAdminClient() {
  return createSupabaseClient<Database>(getSupabaseUrl(), getServiceRoleKey(), {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

/** Soft check used when admin features are optional during local UI work. */
export function canCreateAdminClient() {
  try {
    getSupabaseUrl();
    getSupabaseAnonKey();
    getServiceRoleKey();
    return true;
  } catch {
    return false;
  }
}
