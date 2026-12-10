"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { writeAuditLog } from "@/lib/audit/write";
import { requireCommissioner } from "@/lib/auth/require-commissioner";
import type { AcquisitionType, Json } from "@/lib/supabase/types";

export type SettingsActionState = {
  error?: string;
  success?: string;
};

const settingsSchema = z.object({
  league_name: z.string().trim().min(1).max(120),
  sleeper_league_id: z
    .string()
    .trim()
    .max(64)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  team_count: z.coerce.number().int().min(2).max(32),
  scoring: z.string().trim().min(1).max(40),
  roster_size: z.coerce.number().int().min(1).max(60),
  ir_spots: z.coerce.number().int().min(0).max(20),
  salary_cap_dollars: z.coerce.number().min(1).max(10_000),
  contract_length_seasons: z.coerce.number().int().min(1).max(10),
  minimum_salary_dollars: z.coerce.number().min(0).max(100),
  dead_cap_threshold_dollars: z.coerce.number().min(0).max(1000),
  dead_cap_percentage: z.coerce.number().int().min(0).max(100),
  dead_cap_free_agent: z.enum(["on", "off"]).optional(),
  expiring_decision_month: z.coerce.number().int().min(1).max(12),
  expiring_decision_day: z.coerce.number().int().min(1).max(31),
  draft_pick_window_seasons: z.coerce.number().int().min(1).max(6),
  rookie_draft_rounds: z.coerce.number().int().min(1).max(10),
  league_timezone: z.string().trim().min(1).max(64),
  reason: z.string().trim().min(1, "Add a short note for the audit log.").max(500),
});

export async function updateLeagueSettingsAction(
  _prev: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  const auth = await requireCommissioner();
  if ("error" in auth) return { error: auth.error };

  const parsed = settingsSchema.safeParse({
    league_name: formData.get("league_name"),
    sleeper_league_id: formData.get("sleeper_league_id") || undefined,
    team_count: formData.get("team_count"),
    scoring: formData.get("scoring"),
    roster_size: formData.get("roster_size"),
    ir_spots: formData.get("ir_spots"),
    salary_cap_dollars: formData.get("salary_cap_dollars"),
    contract_length_seasons: formData.get("contract_length_seasons"),
    minimum_salary_dollars: formData.get("minimum_salary_dollars"),
    dead_cap_threshold_dollars: formData.get("dead_cap_threshold_dollars"),
    dead_cap_percentage: formData.get("dead_cap_percentage"),
    dead_cap_free_agent: formData.get("dead_cap_free_agent") ? "on" : "off",
    expiring_decision_month: formData.get("expiring_decision_month"),
    expiring_decision_day: formData.get("expiring_decision_day"),
    draft_pick_window_seasons: formData.get("draft_pick_window_seasons"),
    rookie_draft_rounds: formData.get("rookie_draft_rounds"),
    league_timezone: formData.get("league_timezone"),
    reason: formData.get("reason"),
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Invalid settings.",
    };
  }

  const data = parsed.data;
  const deadCapTypes: AcquisitionType[] =
    data.dead_cap_free_agent === "on" ? ["free_agent"] : [];

  const { data: before, error: readError } = await auth.supabase
    .from("league_settings")
    .select("*")
    .limit(1)
    .maybeSingle();

  if (readError) return { error: readError.message };
  if (!before) return { error: "League settings row is missing. Run migrations/seed." };

  const patch = {
    league_name: data.league_name,
    sleeper_league_id: data.sleeper_league_id,
    team_count: data.team_count,
    scoring: data.scoring,
    roster_size: data.roster_size,
    ir_spots: data.ir_spots,
    salary_cap_cents: Math.round(data.salary_cap_dollars * 100),
    contract_length_seasons: data.contract_length_seasons,
    minimum_salary_cents: Math.round(data.minimum_salary_dollars * 100),
    dead_cap_threshold_cents: Math.round(data.dead_cap_threshold_dollars * 100),
    dead_cap_percentage: data.dead_cap_percentage,
    dead_cap_acquisition_types: deadCapTypes,
    expiring_decision_month: data.expiring_decision_month,
    expiring_decision_day: data.expiring_decision_day,
    draft_pick_window_seasons: data.draft_pick_window_seasons,
    rookie_draft_rounds: data.rookie_draft_rounds,
    league_timezone: data.league_timezone,
  };

  const { data: after, error } = await auth.supabase
    .from("league_settings")
    .update(patch)
    .eq("id", before.id)
    .select("*")
    .single();

  if (error || !after) {
    return { error: error?.message ?? "Failed to update settings." };
  }

  await writeAuditLog({
    actor: auth.profile,
    action: "update_league_settings",
    entityType: "league_settings",
    entityId: after.id,
    beforeValue: before as unknown as Json,
    afterValue: after as unknown as Json,
    reason: data.reason,
  });

  revalidatePath("/commissioner/settings");
  revalidatePath("/more");
  revalidatePath("/");

  return { success: "League settings saved." };
}
