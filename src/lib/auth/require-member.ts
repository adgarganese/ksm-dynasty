import { isApprovedMember } from "@/lib/auth/permissions";
import { ensureProfileForUser } from "@/lib/auth/profile";
import { createClient } from "@/lib/supabase/server";
import type { Database, Profile } from "@/lib/supabase/types";
import type { SupabaseClient } from "@supabase/supabase-js";

export type MemberContext = {
  supabase: SupabaseClient<Database>;
  profile: Profile;
};

export async function requireApprovedMember(): Promise<
  MemberContext | { error: string }
> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: "You must be signed in." };
  }
  const profile = await ensureProfileForUser(user);
  if (!isApprovedMember(profile)) {
    return { error: "Your account must be approved to use trades." };
  }
  return { supabase, profile };
}
