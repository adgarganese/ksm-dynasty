import { LEAGUE_DEFAULTS, type CapSettings, type LeaguePhase } from "@/lib/rules";
import { getSleeperLeagueId } from "@/lib/env";
import { fetchLeague, fetchNflState } from "@/lib/sleeper/api";
import { createAdminClient } from "@/lib/supabase/admin";
import type { LeagueSettings, Season } from "@/lib/supabase/types";
import type { SyncContext, SyncTriggerSource } from "@/lib/sync/types";

function toCapSettings(settings: LeagueSettings): CapSettings {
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

function phaseFromSleeperStatus(
  leagueStatus: string | null | undefined,
  nflSeasonType: string,
): LeaguePhase {
  if (leagueStatus === "in_season") return "IN_SEASON";
  if (leagueStatus === "complete" || leagueStatus === "pre_draft") {
    return "OFFSEASON";
  }
  // drafting / unknown → treat pre/post NFL as offseason for contract year-1
  if (nflSeasonType === "regular") return "IN_SEASON";
  return "OFFSEASON";
}

export async function loadSyncContext(args: {
  triggerSource: SyncTriggerSource;
  actorLabel: string;
  leagueIdOverride?: string | null;
}): Promise<SyncContext> {
  const admin = createAdminClient();

  const { data: settingsRow, error: settingsError } = await admin
    .from("league_settings")
    .select("*")
    .limit(1)
    .maybeSingle();

  if (settingsError) throw new Error(settingsError.message);
  if (!settingsRow) {
    throw new Error(
      "league_settings row missing. Run the Phase 3 migration/seed first.",
    );
  }

  const leagueId =
    args.leagueIdOverride?.trim() ||
    settingsRow.sleeper_league_id?.trim() ||
    getSleeperLeagueId();

  if (!leagueId) {
    throw new Error(
      "No Sleeper league ID. Set SLEEPER_LEAGUE_ID or league_settings.sleeper_league_id.",
    );
  }

  const [nflState, league] = await Promise.all([
    fetchNflState(),
    fetchLeague(leagueId),
  ]);

  if (!league) {
    throw new Error(`Sleeper league ${leagueId} not found.`);
  }

  const seasonYear = Number.parseInt(league.season || nflState.league_season, 10);
  if (!Number.isFinite(seasonYear)) {
    throw new Error(`Could not parse season year from Sleeper (${league.season}).`);
  }

  const phase = phaseFromSleeperStatus(league.status, nflState.season_type);
  // IN_SEASON: year-1 for FAs is current; rookies / offseason acquisitions use next year.
  // OFFSEASON: league.season is typically the upcoming season already.
  const resolvedUpcoming =
    phase === "OFFSEASON" ? seasonYear : seasonYear + 1;

  // Persist sleeper_league_id onto settings if empty
  if (!settingsRow.sleeper_league_id) {
    await admin
      .from("league_settings")
      .update({ sleeper_league_id: leagueId })
      .eq("id", settingsRow.id);
    settingsRow.sleeper_league_id = leagueId;
  }

  // Upsert current season row
  const { data: existingSeason } = await admin
    .from("seasons")
    .select("*")
    .eq("season", seasonYear)
    .maybeSingle();

  let season: Season;
  if (existingSeason) {
    const { data: updated, error } = await admin
      .from("seasons")
      .update({
        sleeper_league_id: leagueId,
        phase,
        is_current: true,
      })
      .eq("id", existingSeason.id)
      .select("*")
      .single();
    if (error || !updated) throw new Error(error?.message ?? "Season update failed");
    season = updated;
  } else {
    // Clear other current flags first
    await admin.from("seasons").update({ is_current: false }).eq("is_current", true);
    const { data: created, error } = await admin
      .from("seasons")
      .insert({
        season: seasonYear,
        sleeper_league_id: leagueId,
        phase,
        is_current: true,
      })
      .select("*")
      .single();
    if (error || !created) throw new Error(error?.message ?? "Season insert failed");
    season = created;
  }

  // Ensure only one current
  await admin
    .from("seasons")
    .update({ is_current: false })
    .neq("id", season.id)
    .eq("is_current", true);

  return {
    leagueId,
    settings: settingsRow,
    capSettings: toCapSettings(settingsRow) ?? LEAGUE_DEFAULTS,
    seasonYear,
    upcomingSeason: resolvedUpcoming,
    phase,
    currentWeek: nflState.leg ?? nflState.week ?? 1,
    baselineTimestamp: settingsRow.baseline_timestamp,
    triggerSource: args.triggerSource,
    actorLabel: args.actorLabel,
  };
}
