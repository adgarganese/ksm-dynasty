"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { phase2Permissions } from "@/lib/auth/permissions";
import { ensureProfileForUser } from "@/lib/auth/profile";
import { getSleeperLeagueId } from "@/lib/env";
import {
  normalizeUsername,
  resolveLeagueOwnerByUsername,
} from "@/lib/sleeper/users";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type ClaimActionState = {
  error?: string;
  success?: string;
};

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    throw new Error("You must be signed in.");
  }
  const profile = await ensureProfileForUser(user);
  return { supabase, user, profile };
}

export async function submitTeamClaimAction(
  _prev: ClaimActionState,
  formData: FormData,
): Promise<ClaimActionState> {
  const username = z
    .string()
    .trim()
    .min(1, "Enter your Sleeper username.")
    .max(40)
    .safeParse(formData.get("sleeperUsername"));

  if (!username.success) {
    return { error: username.error.issues[0]?.message ?? "Invalid username." };
  }

  const { profile } = await requireUser();

  if (!phase2Permissions.submitTeamClaim(profile)) {
    return {
      error: profile.team_id
        ? "Your account is already linked to a team."
        : "You cannot submit a claim right now.",
    };
  }

  const admin = createAdminClient();
  const normalized = normalizeUsername(username.data);

  const { data: existingPending } = await admin
    .from("team_claims")
    .select("id")
    .eq("user_id", profile.id)
    .eq("status", "pending")
    .maybeSingle();

  if (existingPending) {
    return {
      error:
        "You already have a pending claim. Wait for commissioner approval.",
    };
  }

  const resolved = await resolveLeagueOwnerByUsername(normalized);
  if (!resolved.ok) {
    return { error: resolved.error };
  }

  let teamId: string | null = null;

  if (getSleeperLeagueId() && resolved.source === "sleeper") {
    const { data: byOwner } = await admin
      .from("teams")
      .select("id")
      .eq("sleeper_owner_id", resolved.owner.sleeperOwnerId)
      .maybeSingle();

    if (byOwner) {
      teamId = byOwner.id;
      await admin
        .from("teams")
        .update({
          sleeper_username: resolved.owner.sleeperUsername,
          name: resolved.owner.teamName,
          avatar: resolved.owner.avatar,
        })
        .eq("id", byOwner.id);
    } else {
      const { data: created, error: createError } = await admin
        .from("teams")
        .insert({
          sleeper_owner_id: resolved.owner.sleeperOwnerId,
          sleeper_username: resolved.owner.sleeperUsername,
          name: resolved.owner.teamName,
          avatar: resolved.owner.avatar,
        })
        .select("id")
        .single();

      if (createError || !created) {
        return {
          error:
            createError?.message ?? "Could not create team for this claim.",
        };
      }
      teamId = created.id;
    }
  } else {
    const { data: localTeam } = await admin
      .from("teams")
      .select("id, name")
      .ilike("sleeper_username", normalized)
      .maybeSingle();

    if (!localTeam) {
      return {
        error: getSleeperLeagueId()
          ? "Could not match that Sleeper username to a league team."
          : `No seeded team matches “${normalized}”. Run supabase/seed/local_teams.sql, or set SLEEPER_LEAGUE_ID. Demo usernames: ownerone … ownertwelve.`,
      };
    }
    teamId = localTeam.id;
  }

  const { data: claimedProfile } = await admin
    .from("profiles")
    .select("id")
    .eq("team_id", teamId)
    .maybeSingle();

  if (claimedProfile) {
    return { error: "That team is already linked to another account." };
  }

  const { data: pendingForTeam } = await admin
    .from("team_claims")
    .select("id")
    .eq("team_id", teamId)
    .eq("status", "pending")
    .maybeSingle();

  if (pendingForTeam) {
    return {
      error:
        "Someone already claimed that team. The commissioner must resolve it first.",
    };
  }

  const { error: insertError } = await admin.from("team_claims").insert({
    user_id: profile.id,
    team_id: teamId,
    sleeper_username: normalized,
    status: "pending",
  });

  if (insertError) {
    return { error: insertError.message };
  }

  revalidatePath("/claim");
  revalidatePath("/pending");
  revalidatePath("/commissioner/claims");
  redirect("/pending");
}

export async function reviewTeamClaimAction(
  _prev: ClaimActionState,
  formData: FormData,
): Promise<ClaimActionState> {
  const parsed = z
    .object({
      claimId: z.string().uuid(),
      decision: z.enum(["approved", "rejected"]),
      note: z.string().trim().max(500).optional(),
    })
    .safeParse({
      claimId: formData.get("claimId"),
      decision: formData.get("decision"),
      note: formData.get("note") || undefined,
    });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid review." };
  }

  const { profile } = await requireUser();
  if (!phase2Permissions.approveTeamClaim(profile)) {
    return { error: "Only the commissioner can approve or reject claims." };
  }

  const admin = createAdminClient();
  const { data: claim, error: claimError } = await admin
    .from("team_claims")
    .select("*")
    .eq("id", parsed.data.claimId)
    .maybeSingle();

  if (claimError || !claim) {
    return { error: claimError?.message ?? "Claim not found." };
  }

  if (claim.status !== "pending") {
    return { error: "This claim was already reviewed." };
  }

  if (parsed.data.decision === "approved") {
    const { data: existingOwner } = await admin
      .from("profiles")
      .select("id")
      .eq("team_id", claim.team_id)
      .maybeSingle();

    if (existingOwner) {
      return { error: "That team is already linked to another account." };
    }

    const { error: linkError } = await admin
      .from("profiles")
      .update({ team_id: claim.team_id })
      .eq("id", claim.user_id);

    if (linkError) {
      return { error: linkError.message };
    }
  }

  const { error: updateError } = await admin
    .from("team_claims")
    .update({
      status: parsed.data.decision,
      note: parsed.data.note ?? null,
      reviewed_by: profile.id,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", claim.id);

  if (updateError) {
    return { error: updateError.message };
  }

  revalidatePath("/commissioner/claims");
  revalidatePath("/pending");
  revalidatePath("/claim");
  revalidatePath("/");

  return {
    success:
      parsed.data.decision === "approved"
        ? "Claim approved. That owner can use the app now."
        : "Claim rejected.",
  };
}

/**
 * Unlink an account from its team so they can claim again
 * (e.g. leave Midnight Express and claim K.YARD / ownerone after rename).
 */
export async function unlinkTeamAction(
  _prev: ClaimActionState,
  formData: FormData,
): Promise<ClaimActionState> {
  const parsed = z
    .object({
      userId: z.string().uuid(),
      note: z.string().trim().max(500).optional(),
    })
    .safeParse({
      userId: formData.get("userId"),
      note: formData.get("note") || undefined,
    });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid unlink." };
  }

  const { profile } = await requireUser();
  if (!phase2Permissions.unlinkTeam(profile)) {
    return { error: "Only the commissioner can unlink a team." };
  }

  const admin = createAdminClient();
  const { data: target, error: targetError } = await admin
    .from("profiles")
    .select("id, email, team_id")
    .eq("id", parsed.data.userId)
    .maybeSingle();

  if (targetError || !target) {
    return { error: targetError?.message ?? "Owner not found." };
  }

  if (!target.team_id) {
    return { error: "That account is not linked to a team." };
  }

  const teamId = target.team_id;

  const { error: clearError } = await admin
    .from("profiles")
    .update({ team_id: null })
    .eq("id", target.id);

  if (clearError) {
    return { error: clearError.message };
  }

  const note =
    parsed.data.note?.trim() ||
    "Unlinked by commissioner so the owner can re-claim another team.";

  const { data: approvedClaims } = await admin
    .from("team_claims")
    .select("id")
    .eq("user_id", target.id)
    .eq("team_id", teamId)
    .eq("status", "approved");

  if (approvedClaims && approvedClaims.length > 0) {
    const { error: claimError } = await admin
      .from("team_claims")
      .update({
        status: "rejected",
        note,
        reviewed_by: profile.id,
        reviewed_at: new Date().toISOString(),
      })
      .in(
        "id",
        approvedClaims.map((c) => c.id),
      );
    if (claimError) {
      return {
        error: `Unlinked profile but claim cleanup failed: ${claimError.message}`,
      };
    }
  }

  const { data: pendingClaims } = await admin
    .from("team_claims")
    .select("id")
    .eq("user_id", target.id)
    .eq("status", "pending");

  if (pendingClaims && pendingClaims.length > 0) {
    await admin
      .from("team_claims")
      .update({
        status: "rejected",
        note: "Cancelled when commissioner unlinked the account.",
        reviewed_by: profile.id,
        reviewed_at: new Date().toISOString(),
      })
      .in(
        "id",
        pendingClaims.map((c) => c.id),
      );
  }

  revalidatePath("/commissioner/claims");
  revalidatePath("/claim");
  revalidatePath("/pending");
  revalidatePath("/");

  return {
    success: `Unlinked ${target.email}. They can claim again (use @ownerone for K.YARD after spreadsheet rename).`,
  };
}
