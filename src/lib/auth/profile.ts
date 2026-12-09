import { getCommissionerEmail } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/supabase/types";

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export async function ensureProfileForUser(user: {
  id: string;
  email?: string | null;
  user_metadata?: Record<string, unknown>;
}): Promise<Profile> {
  const email = normalizeEmail(user.email ?? "");
  if (!email) {
    throw new Error("Authenticated user is missing an email address.");
  }

  const admin = createAdminClient();
  const commissionerEmail = getCommissionerEmail();
  const shouldBeCommissioner = email === commissionerEmail;
  const displayName =
    typeof user.user_metadata?.display_name === "string"
      ? user.user_metadata.display_name
      : (email.split("@")[0] ?? "Owner");

  const { data: existing, error: readError } = await admin
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (readError) {
    throw new Error(readError.message);
  }

  if (!existing) {
    const { data: created, error: insertError } = await admin
      .from("profiles")
      .insert({
        id: user.id,
        email,
        display_name: displayName,
        role: shouldBeCommissioner ? "commissioner" : "owner",
      })
      .select("*")
      .single();

    if (insertError || !created) {
      throw new Error(insertError?.message ?? "Failed to create profile.");
    }
    return created;
  }

  if (shouldBeCommissioner && existing.role !== "commissioner") {
    const { data: promoted, error: promoteError } = await admin
      .from("profiles")
      .update({ role: "commissioner", email })
      .eq("id", user.id)
      .select("*")
      .single();

    if (promoteError || !promoted) {
      throw new Error(
        promoteError?.message ?? "Failed to promote commissioner.",
      );
    }
    return promoted;
  }

  if (existing.email !== email) {
    const { data: updated, error: updateError } = await admin
      .from("profiles")
      .update({ email })
      .eq("id", user.id)
      .select("*")
      .single();

    if (updateError || !updated) {
      throw new Error(updateError?.message ?? "Failed to sync profile email.");
    }
    return updated;
  }

  return existing;
}

export async function getCurrentProfile(): Promise<Profile | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  try {
    return await ensureProfileForUser(user);
  } catch {
    const { data } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .maybeSingle();
    return data;
  }
}
