"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { writeAuditLog } from "@/lib/audit/write";
import {
  canRunAugust15Processing,
  canStartNewLeagueYear,
} from "@/lib/auth/permissions";
import { requireCommissioner } from "@/lib/auth/require-commissioner";
import {
  previewAugust15,
  previewNewLeagueYear,
  runAugust15,
  runNewLeagueYear,
  type August15Preview,
  type NewLeagueYearPreview,
} from "@/lib/expiring";

export type LeagueYearActionState = {
  error?: string;
  success?: string;
  preview?: NewLeagueYearPreview;
  augustPreview?: August15Preview;
};

function revalidateLeagueYearPaths() {
  revalidatePath("/expiring");
  revalidatePath("/");
  revalidatePath("/more");
  revalidatePath("/commissioner/league-year");
  revalidatePath("/commissioner/august-15");
  revalidatePath("/draft-picks");
  revalidatePath("/teams");
  revalidatePath("/audit");
}

export async function previewNewLeagueYearAction(): Promise<LeagueYearActionState> {
  const auth = await requireCommissioner();
  if ("error" in auth) return { error: auth.error };
  if (!canStartNewLeagueYear(auth.profile)) {
    return { error: "Only the commissioner can start a new league year." };
  }
  try {
    const preview = await previewNewLeagueYear();
    return { preview };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Preview failed." };
  }
}

const confirmYearSchema = z.object({
  confirmEndedSeason: z.coerce.number().int().min(2000).max(2100),
  sleeperLeagueId: z.string().trim().max(64).optional().or(z.literal("")),
  confirmText: z.string().trim(),
});

export async function confirmNewLeagueYearAction(
  _prev: LeagueYearActionState,
  formData: FormData,
): Promise<LeagueYearActionState> {
  const auth = await requireCommissioner();
  if ("error" in auth) return { error: auth.error };
  if (!canStartNewLeagueYear(auth.profile)) {
    return { error: "Only the commissioner can start a new league year." };
  }

  const parsed = confirmYearSchema.safeParse({
    confirmEndedSeason: formData.get("confirm_ended_season"),
    sleeperLeagueId: (formData.get("sleeper_league_id") as string) || "",
    confirmText: formData.get("confirm_text"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid form." };
  }
  if (parsed.data.confirmText.toUpperCase() !== "START") {
    return { error: 'Type START to confirm.' };
  }

  try {
    const preview = await previewNewLeagueYear();
    const result = await runNewLeagueYear({
      actorId: auth.profile.id,
      confirmEndedSeason: parsed.data.confirmEndedSeason,
      sleeperLeagueIdOverride: parsed.data.sleeperLeagueId || null,
    });

    await writeAuditLog({
      actor: auth.profile,
      action: "start_new_league_year",
      entityType: "season",
      entityId: String(result.upcomingSeason),
      beforeValue: {
        ended_season: preview.endedSeason,
        phase: preview.currentPhase,
      },
      afterValue: result,
      reason: `Started ${result.upcomingSeason} league year`,
    });

    revalidateLeagueYearPaths();
    return {
      success: `League year ${result.upcomingSeason} started. Marked ${result.expiringMarked} expiring, cleared ${result.deadCapCleared} dead-cap rows, created ${result.draftPicksCreated} draft picks.`,
      preview,
    };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Failed to start year." };
  }
}

export async function previewAugust15Action(): Promise<LeagueYearActionState> {
  const auth = await requireCommissioner();
  if ("error" in auth) return { error: auth.error };
  if (!canRunAugust15Processing(auth.profile)) {
    return { error: "Only the commissioner can run August 15 processing." };
  }
  try {
    const augustPreview = await previewAugust15();
    return { augustPreview };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Preview failed." };
  }
}

const runAugSchema = z.object({
  confirmText: z.string().trim(),
});

export async function runAugust15Action(
  _prev: LeagueYearActionState,
  formData: FormData,
): Promise<LeagueYearActionState> {
  const auth = await requireCommissioner();
  if ("error" in auth) return { error: auth.error };
  if (!canRunAugust15Processing(auth.profile)) {
    return { error: "Only the commissioner can run August 15 processing." };
  }

  const parsed = runAugSchema.safeParse({
    confirmText: formData.get("confirm_text"),
  });
  if (!parsed.success) {
    return { error: "Confirmation required." };
  }
  if (parsed.data.confirmText.toUpperCase() !== "RUN") {
    return { error: 'Type RUN to confirm August 15 processing.' };
  }

  try {
    const before = await previewAugust15();
    const result = await runAugust15({ actorId: auth.profile.id });

    await writeAuditLog({
      actor: auth.profile,
      action: "august_15_processing",
      entityType: "season",
      entityId: String(result.upcomingSeason),
      beforeValue: {
        total_resign: before.totalResign,
        total_release: before.totalRelease,
      },
      afterValue: {
        resign_count: result.resignCount,
        release_count: result.releaseCount,
      },
      reason: "Ran August 15 deadline processing",
    });

    revalidateLeagueYearPaths();
    return {
      success: `August 15 complete: ${result.resignCount} re-signed, ${result.releaseCount} released. Owners must drop released players in Sleeper.`,
      augustPreview: before,
    };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "August 15 run failed." };
  }
}
