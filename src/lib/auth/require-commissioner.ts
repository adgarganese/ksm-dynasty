import { isCommissionerRole } from "@/lib/auth/permissions";
import { ensureProfileForUser } from "@/lib/auth/profile";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/supabase/types";
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/types";

export type CommissionerContext = {
  supabase: SupabaseClient<Database>;
  profile: Profile;
};

export async function requireCommissioner(): Promise<
  CommissionerContext | { error: string }
> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: "You must be signed in." };
  }
  const profile = await ensureProfileForUser(user);
  if (!isCommissionerRole(profile.role)) {
    return { error: "Only the commissioner can do that." };
  }
  return { supabase, profile };
}
