import type { SleeperTradedPick } from "@/lib/sleeper/types";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Team } from "@/lib/supabase/types";
import type { SyncContext } from "@/lib/sync/types";

/**
 * Ensure draft_picks rows exist for the rolling window, then apply traded-pick owners.
 * No taxi. Does not invent pick_in_round until draft slot is known.
 */
export async function syncDraftPicks(args: {
  teams: Team[];
  tradedPicks: SleeperTradedPick[];
  ctx: SyncContext;
}): Promise<number> {
  const admin = createAdminClient();
  const window = args.ctx.settings.draft_pick_window_seasons;
  const rounds = args.ctx.settings.rookie_draft_rounds;
  const startSeason =
    args.ctx.phase === "OFFSEASON"
      ? args.ctx.seasonYear
      : args.ctx.seasonYear + 1;

  const seasons = Array.from({ length: window }, (_, i) => startSeason + i);
  const rosterToTeam = new Map<number, Team>();
  for (const team of args.teams) {
    if (team.sleeper_roster_id != null) {
      rosterToTeam.set(team.sleeper_roster_id, team);
    }
  }

  let upserted = 0;

  for (const season of seasons) {
    for (const team of args.teams) {
      for (let round = 1; round <= rounds; round++) {
        const { data: existing } = await admin
          .from("draft_picks")
          .select("id")
          .eq("season", season)
          .eq("round", round)
          .eq("original_team_id", team.id)
          .maybeSingle();

        if (!existing) {
          const { error } = await admin.from("draft_picks").insert({
            season,
            round,
            original_team_id: team.id,
            current_team_id: team.id,
          });
          if (error) throw new Error(error.message);
          upserted += 1;
        }
      }
    }
  }

  // Apply current owners from traded_picks endpoint
  for (const pick of args.tradedPicks) {
    const season = Number.parseInt(pick.season, 10);
    if (!Number.isFinite(season)) continue;
    if (!seasons.includes(season)) continue;

    const original = rosterToTeam.get(pick.roster_id);
    const current = rosterToTeam.get(pick.owner_id);
    if (!original || !current) continue;

    const { data: row, error } = await admin
      .from("draft_picks")
      .update({ current_team_id: current.id })
      .eq("season", season)
      .eq("round", pick.round)
      .eq("original_team_id", original.id)
      .select("id")
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (row) upserted += 1;
  }

  return upserted;
}
