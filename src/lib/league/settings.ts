import type { CapSettings } from "@/lib/rules";
import { LEAGUE_DEFAULTS } from "@/lib/rules";
import type { LeagueSettings } from "@/lib/supabase/types";

/** Map DB league_settings row → rules CapSettings. */
export function capSettingsFromRow(
  settings: LeagueSettings | null | undefined,
): CapSettings {
  if (!settings) return LEAGUE_DEFAULTS;
  return {
    salaryCapCents: settings.salary_cap_cents,
    contractLengthSeasons: settings.contract_length_seasons,
    minimumSalaryCents: settings.minimum_salary_cents,
    deadCapThresholdCents: settings.dead_cap_threshold_cents,
    deadCapPercentage: settings.dead_cap_percentage,
    deadCapAcquisitionTypes: settings.dead_cap_acquisition_types,
    maxActiveRoster: settings.roster_size,
    maxIr: settings.ir_spots,
  };
}
