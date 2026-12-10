"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { writeAuditLog } from "@/lib/audit/write";
import {
  canReviewTrades,
  canSubmitTradeForReview,
  isCommissionerRole,
} from "@/lib/auth/permissions";
import { requireCommissioner } from "@/lib/auth/require-commissioner";
import { requireApprovedMember } from "@/lib/auth/require-member";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  TRADE_UI_MAX_TEAMS,
  TRADE_UI_MIN_TEAMS,
} from "@/lib/trades/constants";

export type TradeActionState = {
  error?: string;
  success?: string;
  scenarioId?: string;
  shareToken?: string;
};

const assetSchema = z
  .object({
    fromTeamId: z.string().uuid(),
    toTeamId: z.string().uuid(),
    contractId: z.string().uuid().nullable().optional(),
    draftPickId: z.string().uuid().nullable().optional(),
  })
  .refine((a) => a.fromTeamId !== a.toTeamId, {
    message: "Sender and receiver must differ.",
  })
  .refine(
    (a) =>
      (Boolean(a.contractId) && !a.draftPickId) ||
      (Boolean(a.draftPickId) && !a.contractId),
    { message: "Each asset needs exactly one player or draft pick." },
  );

const saveSchema = z.object({
  scenarioId: z.string().uuid().optional().or(z.literal("")),
  title: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(2000).optional(),
  teamIds: z
    .array(z.string().uuid())
    .min(TRADE_UI_MIN_TEAMS)
    .max(TRADE_UI_MAX_TEAMS),
  assets: z.array(assetSchema).max(80),
});

function revalidateTradePaths(scenarioId?: string) {
  revalidatePath("/trades");
  revalidatePath("/trades/new");
  revalidatePath("/");
  revalidatePath("/more");
  revalidatePath("/commissioner/trades");
  if (scenarioId) {
    revalidatePath(`/trades/${scenarioId}`);
  }
}

function parseAssetsJson(raw: FormDataEntryValue | null) {
  if (typeof raw !== "string" || !raw.trim()) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function parseTeamIds(raw: FormDataEntryValue | null) {
  if (typeof raw !== "string" || !raw.trim()) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function saveTradeScenarioAction(
  _prev: TradeActionState,
  formData: FormData,
): Promise<TradeActionState> {
  const auth = await requireApprovedMember();
  if ("error" in auth) return { error: auth.error };

  const teamIds = parseTeamIds(formData.get("team_ids"));
  const assets = parseAssetsJson(formData.get("assets"));
  if (!teamIds || !assets) {
    return { error: "Invalid trade payload." };
  }

  const parsed = saveSchema.safeParse({
    scenarioId: formData.get("scenario_id") || undefined,
    title: (formData.get("title") as string) || undefined,
    notes: (formData.get("notes") as string) || undefined,
    teamIds,
    assets: assets.map((row) => {
      const r = row as Record<string, unknown>;
      return {
        fromTeamId: r.fromTeamId,
        toTeamId: r.toTeamId,
        contractId: r.contractId ?? null,
        draftPickId: r.draftPickId ?? null,
      };
    }),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid trade." };
  }

  const data = parsed.data;
  const uniqueTeams = [...new Set(data.teamIds)];
  if (uniqueTeams.length !== data.teamIds.length) {
    return { error: "Pick distinct teams." };
  }
  if (
    uniqueTeams.length < TRADE_UI_MIN_TEAMS ||
    uniqueTeams.length > TRADE_UI_MAX_TEAMS
  ) {
    return {
      error: `Choose ${TRADE_UI_MIN_TEAMS}–${TRADE_UI_MAX_TEAMS} teams for v1.`,
    };
  }

  for (const asset of data.assets) {
    if (
      !uniqueTeams.includes(asset.fromTeamId) ||
      !uniqueTeams.includes(asset.toTeamId)
    ) {
      return { error: "Every asset must stay within the selected teams." };
    }
  }

  const payload = {
    title: data.title?.trim() || null,
    notes: data.notes?.trim() || null,
    team_ids: uniqueTeams,
  };

  let scenarioId = data.scenarioId || undefined;
  let shareToken: string | undefined;

  if (scenarioId) {
    const { data: existing, error: readError } = await auth.supabase
      .from("trade_scenarios")
      .select("*")
      .eq("id", scenarioId)
      .maybeSingle();
    if (readError) return { error: readError.message };
    if (!existing) return { error: "Trade scenario not found." };
    if (
      existing.created_by !== auth.profile.id &&
      !isCommissionerRole(auth.profile.role)
    ) {
      return { error: "You can only edit your own saved trades." };
    }

    const { data: updated, error } = await auth.supabase
      .from("trade_scenarios")
      .update(payload)
      .eq("id", scenarioId)
      .select("*")
      .single();
    if (error || !updated) {
      return { error: error?.message ?? "Failed to update trade." };
    }
    shareToken = updated.share_token;

    const { error: deleteError } = await auth.supabase
      .from("trade_scenario_assets")
      .delete()
      .eq("scenario_id", scenarioId);
    if (deleteError) return { error: deleteError.message };
  } else {
    const { data: created, error } = await auth.supabase
      .from("trade_scenarios")
      .insert({
        ...payload,
        created_by: auth.profile.id,
      })
      .select("*")
      .single();
    if (error || !created) {
      return { error: error?.message ?? "Failed to save trade." };
    }
    scenarioId = created.id;
    shareToken = created.share_token;
  }

  if (data.assets.length) {
    const { error: insertError } = await auth.supabase
      .from("trade_scenario_assets")
      .insert(
        data.assets.map((asset) => ({
          scenario_id: scenarioId!,
          from_team_id: asset.fromTeamId,
          to_team_id: asset.toTeamId,
          contract_id: asset.contractId ?? null,
          draft_pick_id: asset.draftPickId ?? null,
        })),
      );
    if (insertError) return { error: insertError.message };
  }

  revalidateTradePaths(scenarioId);
  return {
    success: "Trade saved. Share link is ready.",
    scenarioId,
    shareToken,
  };
}

export async function deleteTradeScenarioAction(
  _prev: TradeActionState,
  formData: FormData,
): Promise<TradeActionState> {
  const auth = await requireApprovedMember();
  if ("error" in auth) return { error: auth.error };

  const id = String(formData.get("scenario_id") ?? "");
  if (!z.string().uuid().safeParse(id).success) {
    return { error: "Invalid scenario." };
  }

  const { data: existing } = await auth.supabase
    .from("trade_scenarios")
    .select("id, created_by")
    .eq("id", id)
    .maybeSingle();
  if (!existing) return { error: "Trade not found." };
  if (
    existing.created_by !== auth.profile.id &&
    !isCommissionerRole(auth.profile.role)
  ) {
    return { error: "You can only delete your own saved trades." };
  }

  const { error } = await auth.supabase
    .from("trade_scenarios")
    .delete()
    .eq("id", id);
  if (error) return { error: error.message };

  revalidateTradePaths(id);
  return { success: "Trade deleted." };
}

export async function submitTradeForReviewAction(
  _prev: TradeActionState,
  formData: FormData,
): Promise<TradeActionState> {
  const auth = await requireApprovedMember();
  if ("error" in auth) return { error: auth.error };

  const scenarioId = String(formData.get("scenario_id") ?? "");
  if (!z.string().uuid().safeParse(scenarioId).success) {
    return { error: "Save the trade before submitting." };
  }

  const { data: scenario } = await auth.supabase
    .from("trade_scenarios")
    .select("*")
    .eq("id", scenarioId)
    .maybeSingle();
  if (!scenario) return { error: "Trade scenario not found." };

  if (!canSubmitTradeForReview(auth.profile, scenario.team_ids)) {
    return {
      error: "You can only submit a trade that includes your team.",
    };
  }

  const { data: assets } = await auth.supabase
    .from("trade_scenario_assets")
    .select("id")
    .eq("scenario_id", scenarioId);
  if (!assets?.length) {
    return { error: "Add at least one player or pick before submitting." };
  }

  const { data: pending } = await auth.supabase
    .from("trade_reviews")
    .select("id")
    .eq("scenario_id", scenarioId)
    .eq("status", "pending")
    .maybeSingle();
  if (pending) {
    return { error: "This trade is already waiting for commissioner review." };
  }

  const { data: review, error } = await auth.supabase
    .from("trade_reviews")
    .insert({
      scenario_id: scenarioId,
      submitted_by: auth.profile.id,
      status: "pending",
    })
    .select("*")
    .single();
  if (error || !review) {
    return { error: error?.message ?? "Failed to submit for review." };
  }

  // Notify commissioner (email/bell UI is Phase 9; rows land now).
  const admin = createAdminClient();
  const { data: commissioners } = await admin
    .from("profiles")
    .select("id")
    .eq("role", "commissioner");
  if (commissioners?.length) {
    await admin.from("notifications").insert(
      commissioners.map((c) => ({
        user_id: c.id,
        kind: "trade_review_submitted",
        title: "Trade submitted for cap review",
        body: scenario.title?.trim() || "Untitled trade scenario",
        href: `/commissioner/trades`,
        payload: { scenario_id: scenarioId, review_id: review.id },
      })),
    );
  }

  revalidateTradePaths(scenarioId);
  return {
    success: "Submitted for commissioner review. Complete the trade in Sleeper after approval.",
    scenarioId,
    shareToken: scenario.share_token,
  };
}

const reviewSchema = z.object({
  reviewId: z.string().uuid(),
  status: z.enum(["approved", "flagged"]),
  note: z.string().trim().max(1000).optional(),
});

export async function resolveTradeReviewAction(
  _prev: TradeActionState,
  formData: FormData,
): Promise<TradeActionState> {
  const auth = await requireCommissioner();
  if ("error" in auth) return { error: auth.error };
  if (!canReviewTrades(auth.profile)) {
    return { error: "Only the commissioner can review trades." };
  }

  const parsed = reviewSchema.safeParse({
    reviewId: formData.get("review_id"),
    status: formData.get("status"),
    note: (formData.get("note") as string) || undefined,
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid review." };
  }

  const { data: existing } = await auth.supabase
    .from("trade_reviews")
    .select("*")
    .eq("id", parsed.data.reviewId)
    .maybeSingle();
  if (!existing) return { error: "Review not found." };
  if (existing.status !== "pending") {
    return { error: "This review was already resolved." };
  }

  const { data: scenario } = await auth.supabase
    .from("trade_scenarios")
    .select("*")
    .eq("id", existing.scenario_id)
    .maybeSingle();
  if (!scenario) return { error: "Trade scenario missing." };

  const { data: updated, error } = await auth.supabase
    .from("trade_reviews")
    .update({
      status: parsed.data.status,
      commissioner_note: parsed.data.note?.trim() || null,
      reviewed_by: auth.profile.id,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", parsed.data.reviewId)
    .select("*")
    .single();
  if (error || !updated) {
    return { error: error?.message ?? "Failed to update review." };
  }

  await writeAuditLog({
    actor: auth.profile,
    action:
      parsed.data.status === "approved"
        ? "trade_review_approved"
        : "trade_review_flagged",
    entityType: "trade_review",
    entityId: updated.id,
    beforeValue: existing,
    afterValue: updated,
    reason: parsed.data.note?.trim() || `Marked ${parsed.data.status}`,
  });

  const admin = createAdminClient();
  const { data: owners } = await admin
    .from("profiles")
    .select("id, team_id")
    .in("team_id", scenario.team_ids);

  const recipientIds = new Set<string>();
  for (const owner of owners ?? []) {
    if (owner.id) recipientIds.add(owner.id);
  }
  recipientIds.add(existing.submitted_by);

  if (recipientIds.size) {
    const label =
      parsed.data.status === "approved" ? "approved" : "flagged";
    await admin.from("notifications").insert(
      [...recipientIds].map((userId) => ({
        user_id: userId,
        kind: `trade_review_${parsed.data.status}`,
        title: `Trade ${label}`,
        body:
          parsed.data.note?.trim() ||
          (scenario.title?.trim()
            ? `${scenario.title} was ${label}.`
            : `Your trade was ${label}.`),
        href: `/trades/${scenario.id}`,
        payload: {
          scenario_id: scenario.id,
          review_id: updated.id,
          status: parsed.data.status,
        },
      })),
    );
  }

  revalidateTradePaths(scenario.id);
  return {
    success:
      parsed.data.status === "approved"
        ? "Trade approved. Owners should complete it in Sleeper."
        : "Trade flagged. Owners were notified.",
    scenarioId: scenario.id,
  };
}
