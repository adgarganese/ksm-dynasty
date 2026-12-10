import {
  createRookieContract,
  pickInRoundFromPickNo,
  type RookieScaleSlot,
} from "@/lib/rules";
import { fetchDraftPicks, fetchLeagueDrafts } from "@/lib/sleeper/api";
import { createAdminClient } from "@/lib/supabase/admin";
import { ensurePlayersExist } from "@/lib/sync/players";
import type { SyncContext, SyncCounts } from "@/lib/sync/types";

function rosterIdNumber(value: number | string | null | undefined): number | null {
  if (value == null || value === "") return null;
  const n = typeof value === "number" ? value : Number.parseInt(String(value), 10);
  return Number.isFinite(n) ? n : null;
}

/**
 * Process completed league drafts → rookie contracts from scale.
 * Skips until baseline_timestamp is set (same as transactions).
 * Idempotent via source_transaction_id = draft:{draft_id}:{pick_no}.
 */
export async function processRookieDrafts(args: {
  ctx: SyncContext;
  rosterToTeam: Map<number, string>;
  teamCount: number;
}): Promise<SyncCounts> {
  const counts: SyncCounts = {
    draftsProcessed: 0,
    rookieContractsCreated: 0,
  };

  if (!args.ctx.baselineTimestamp) {
    return counts;
  }

  const admin = createAdminClient();
  const drafts = await fetchLeagueDrafts(args.ctx.leagueId);
  const completed = drafts.filter((d) => d.status === "complete");

  const { data: scaleRows, error: scaleError } = await admin
    .from("rookie_scale")
    .select("round, pick_in_round, salary_cents");
  if (scaleError) throw new Error(scaleError.message);

  const scale: RookieScaleSlot[] = (scaleRows ?? []).map((r) => ({
    round: r.round,
    pickInRound: r.pick_in_round,
    salaryCents: r.salary_cents,
  }));

  for (const draft of completed) {
    // Only treat drafts for the upcoming / current league year as rookies
    const draftSeason = Number.parseInt(draft.season, 10);
    if (
      Number.isFinite(draftSeason) &&
      draftSeason < args.ctx.seasonYear - 1
    ) {
      // Historical dynasty drafts before we care — skip contract creation
      continue;
    }

    const picks = await fetchDraftPicks(draft.draft_id);
    counts.draftsProcessed = (counts.draftsProcessed ?? 0) + 1;

    const playerIds = picks.map((p) => p.player_id).filter(Boolean);
    await ensurePlayersExist(playerIds);

    for (const pick of picks) {
      if (!pick.player_id) continue;
      if (pick.is_keeper) continue;

      const rosterId = rosterIdNumber(pick.roster_id);
      if (rosterId == null) continue;
      const teamId = args.rosterToTeam.get(rosterId);
      if (!teamId) continue;

      const sourceId = `draft:${draft.draft_id}:${pick.pick_no}`;
      const { data: existing } = await admin
        .from("contracts")
        .select("id")
        .eq("source_transaction_id", sourceId)
        .maybeSingle();
      if (existing) continue;

      const { data: activeSamePlayer } = await admin
        .from("contracts")
        .select("id")
        .eq("player_id", pick.player_id)
        .eq("status", "active")
        .maybeSingle();
      if (activeSamePlayer) continue;

      const pickInRound = pickInRoundFromPickNo(
        pick.pick_no,
        args.teamCount,
      );

      try {
        const contract = createRookieContract({
          id: crypto.randomUUID(),
          teamId,
          playerId: pick.player_id,
          round: pick.round,
          pickInRound,
          scale,
          upcomingSeason: args.ctx.upcomingSeason,
          sourceTransactionId: sourceId,
          settings: args.ctx.capSettings,
        });

        const { error } = await admin.from("contracts").insert({
          player_id: contract.playerId,
          team_id: contract.teamId,
          salary_cents: contract.salaryCents,
          first_season: contract.firstSeason,
          last_season: contract.lastSeason,
          acquisition_type: contract.acquisitionType,
          status: "active",
          source_transaction_id: contract.sourceTransactionId,
          on_ir: false,
          notes: `Rookie draft ${draft.draft_id} pick ${pick.pick_no}`,
        });
        if (error) throw new Error(error.message);

        // Stamp pick_in_round on draft_picks when known
        await admin
          .from("draft_picks")
          .update({
            pick_in_round: pickInRound,
            sleeper_pick_id: `${draft.draft_id}:${pick.pick_no}`,
            current_team_id: teamId,
          })
          .eq("season", contract.firstSeason)
          .eq("round", pick.round)
          .eq("original_team_id", teamId);

        counts.rookieContractsCreated =
          (counts.rookieContractsCreated ?? 0) + 1;
      } catch (err) {
        // Scale not set → open discrepancy instead of failing the whole sync
        const message =
          err instanceof Error ? err.message : "Rookie contract failed";
        await admin.from("discrepancies").insert({
          team_id: teamId,
          player_id: pick.player_id,
          status: "open",
          kind: "rookie_scale_missing",
          suggested_fix:
            "Enter rookie scale salaries, then re-run Sync now.",
          details: {
            draft_id: draft.draft_id,
            pick_no: pick.pick_no,
            round: pick.round,
            pick_in_round: pickInRound,
            error: message,
          },
        });
      }
    }
  }

  return counts;
}
