import {
  draftPickSalaryDisplay,
} from "@/lib/league/rookie-pick";
import type { LeagueContext, DraftPickWithTeams } from "@/lib/league/load";
import type { ContractWithPlayer } from "@/lib/league/load";
import type {
  PlannerContract,
  PlannerPick,
  PlannerScenarioSeed,
  TradePlannerProps,
} from "@/lib/trades/planner-types";
import type { Profile, TradeReview } from "@/lib/supabase/types";
import type { TradeScenarioBundle } from "@/lib/trades/load";
import { isCommissionerRole } from "@/lib/auth/permissions";
import type { PlayerPosition } from "@/lib/supabase/types";

export function buildPlannerContracts(
  contracts: ContractWithPlayer[],
): PlannerContract[] {
  return contracts.map((c) => ({
    id: c.id,
    teamId: c.team_id,
    playerId: c.player_id,
    playerName: c.player?.full_name ?? c.player_id,
    position: (c.player?.position as PlayerPosition | null) ?? null,
    nflTeam: c.player?.nfl_team ?? null,
    salaryCents: c.salary_cents,
    onIr: c.on_ir,
    firstSeason: c.first_season,
    lastSeason: c.last_season,
    acquisitionType: c.acquisition_type,
  }));
}

export function buildPlannerPicks(
  picks: DraftPickWithTeams[],
  ctx: LeagueContext,
): PlannerPick[] {
  return picks.map((p) => {
    const salary = draftPickSalaryDisplay({
      round: p.round,
      pickInRound: p.pick_in_round,
      scale: ctx.rookieScaleSlots,
    });
    return {
      id: p.id,
      season: p.season,
      round: p.round,
      pickInRound: p.pick_in_round,
      originalTeamId: p.original_team_id,
      currentTeamId: p.current_team_id,
      originalTeamName: p.original_team?.name ?? "Original",
      salaryLabel: salary.label,
    };
  });
}

export function buildScenarioSeed(
  bundle: TradeScenarioBundle,
  profile: Profile,
): PlannerScenarioSeed {
  return {
    id: bundle.scenario.id,
    title: bundle.scenario.title ?? "",
    notes: bundle.scenario.notes ?? "",
    shareToken: bundle.scenario.share_token,
    teamIds: bundle.scenario.team_ids,
    assets: bundle.assets.map((a) => ({
      key: a.id,
      fromTeamId: a.from_team_id,
      toTeamId: a.to_team_id,
      contractId: a.contract_id ?? undefined,
      draftPickId: a.draft_pick_id ?? undefined,
    })),
    reviewStatus: (bundle.latestReview?.status as TradeReview["status"]) ?? null,
    reviewNote: bundle.latestReview?.commissioner_note ?? null,
    canEdit:
      bundle.scenario.created_by === profile.id ||
      isCommissionerRole(profile.role),
  };
}

export function buildTradePlannerProps(args: {
  ctx: LeagueContext;
  contracts: ContractWithPlayer[];
  picks: DraftPickWithTeams[];
  profile: Profile;
  scenario: TradeScenarioBundle | null;
}): TradePlannerProps {
  return {
    teams: args.ctx.teams.map((t) => ({
      id: t.id,
      name: t.name,
      avatar: t.avatar,
    })),
    contracts: buildPlannerContracts(args.contracts),
    picks: buildPlannerPicks(args.picks, args.ctx),
    contractInputs: args.ctx.contractInputs,
    deadCapEntries: args.ctx.deadCapEntries,
    capSettings: args.ctx.capSettings,
    currentSeason: args.ctx.currentSeason,
    viewerTeamId: args.profile.team_id,
    isCommissioner: isCommissionerRole(args.profile.role),
    scenario: args.scenario
      ? buildScenarioSeed(args.scenario, args.profile)
      : null,
  };
}
