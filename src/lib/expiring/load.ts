import {
  aavResignSalaryCents,
  availableCapForAugust15,
  processAugust15ForTeam,
  projectedCapAfterExpiringChoices,
  type ExpiringProcessResult,
  type PendingExpiringPlayer,
  type ProjectedCapAfterChoices,
} from "@/lib/rules";
import { nextExpiringDeadline } from "@/lib/league/deadline";
import { loadLeagueContext, type LeagueContext } from "@/lib/league/load";
import { createClient } from "@/lib/supabase/server";
import type {
  Contract,
  ExpiringChoice,
  ExpiringDecision,
  Player,
  Team,
} from "@/lib/supabase/types";

export type ExpiringPlayerRow = {
  contract: Contract;
  player: Pick<
    Player,
    "id" | "full_name" | "position" | "nfl_team" | "status"
  > | null;
  team: Team;
  decision: ExpiringDecision | null;
  aavCents: number | null;
  aavPending: boolean;
  effectiveResignSalaryCents: number;
  choice: ExpiringChoice;
  priority: number | null;
};

export type ExpiringTeamGroup = {
  team: Team;
  players: ExpiringPlayerRow[];
  projection: ProjectedCapAfterChoices;
  availableCapCents: number;
  augustPreview: ExpiringProcessResult[];
  canEdit: boolean;
};

export type ExpiringPageData = {
  ctx: LeagueContext;
  upcomingSeason: number;
  endedSeason: number | null;
  groups: ExpiringTeamGroup[];
  deadline: ReturnType<typeof nextExpiringDeadline> | null;
  pendingDecisionCount: number;
};

function toPending(row: ExpiringPlayerRow): PendingExpiringPlayer {
  return {
    contractId: row.contract.id,
    playerId: row.contract.player_id,
    teamId: row.contract.team_id,
    aavCents: row.aavCents,
    choice:
      row.choice === "resign" || row.choice === "release"
        ? row.choice
        : "pending",
    priority: row.priority,
  };
}

export async function loadExpiringPageData(args: {
  viewerTeamId: string | null;
  isCommissioner: boolean;
}): Promise<ExpiringPageData> {
  const ctx = await loadLeagueContext();
  const supabase = await createClient();

  // After Start New League Year, current season is the upcoming one and
  // pending contracts still have last_season = ended year.
  const pendingContracts = ctx.contracts.filter(
    (c) => c.status === "pending_expiring",
  );

  const endedSeason =
    pendingContracts.length > 0
      ? Math.max(...pendingContracts.map((c) => c.last_season))
      : ctx.phase === "OFFSEASON"
        ? ctx.currentSeason - 1
        : null;

  const upcomingSeason =
    pendingContracts.length > 0
      ? (endedSeason ?? ctx.currentSeason - 1) + 1
      : ctx.phase === "OFFSEASON"
        ? ctx.currentSeason
        : ctx.currentSeason + 1;

  const contractIds = pendingContracts.map((c) => c.id);
  const playerIds = [...new Set(pendingContracts.map((c) => c.player_id))];

  const [{ data: decisions }, { data: players }, { data: aavRows }] =
    await Promise.all([
      contractIds.length
        ? supabase
            .from("expiring_decisions")
            .select("*")
            .eq("season", upcomingSeason)
            .in("contract_id", contractIds)
        : Promise.resolve({ data: [] as ExpiringDecision[] }),
      playerIds.length
        ? supabase
            .from("players")
            .select("id, full_name, position, nfl_team, status")
            .in("id", playerIds)
        : Promise.resolve({
            data: [] as Pick<
              Player,
              "id" | "full_name" | "position" | "nfl_team" | "status"
            >[],
          }),
      playerIds.length
        ? supabase
            .from("aav_values")
            .select("player_id, value_cents, created_at")
            .eq("season", upcomingSeason)
            .in("player_id", playerIds)
            .order("created_at", { ascending: false })
        : Promise.resolve({
            data: [] as { player_id: string; value_cents: number }[],
          }),
    ]);

  const decisionByContract = new Map(
    (decisions ?? []).map((d) => [d.contract_id, d]),
  );
  const playerById = new Map((players ?? []).map((p) => [p.id, p]));
  const aavByPlayer = new Map<string, number>();
  for (const row of aavRows ?? []) {
    if (!aavByPlayer.has(row.player_id)) {
      aavByPlayer.set(row.player_id, row.value_cents);
    }
  }
  const teamById = new Map(ctx.teams.map((t) => [t.id, t]));

  const rows: ExpiringPlayerRow[] = pendingContracts
    .map((contract) => {
      const team = teamById.get(contract.team_id);
      if (!team) return null;
      const decision = decisionByContract.get(contract.id) ?? null;
      const aavCents = aavByPlayer.get(contract.player_id) ?? null;
      const choice = decision?.choice ?? "pending";
      const priority = decision?.priority ?? null;
      return {
        contract,
        player: playerById.get(contract.player_id) ?? null,
        team,
        decision,
        aavCents,
        aavPending: aavCents == null,
        effectiveResignSalaryCents: aavResignSalaryCents(
          aavCents,
          ctx.capSettings.minimumSalaryCents,
        ),
        choice,
        priority,
      } satisfies ExpiringPlayerRow;
    })
    .filter((r): r is ExpiringPlayerRow => r != null);

  const byTeam = new Map<string, ExpiringPlayerRow[]>();
  for (const row of rows) {
    const list = byTeam.get(row.team.id) ?? [];
    list.push(row);
    byTeam.set(row.team.id, list);
  }

  const groups: ExpiringTeamGroup[] = ctx.teams
    .map((team) => {
      const playersForTeam = byTeam.get(team.id) ?? [];
      if (!playersForTeam.length) return null;
      playersForTeam.sort((a, b) => {
        const pa = a.priority ?? Number.MAX_SAFE_INTEGER;
        const pb = b.priority ?? Number.MAX_SAFE_INTEGER;
        if (pa !== pb) return pa - pb;
        return (
          b.effectiveResignSalaryCents - a.effectiveResignSalaryCents ||
          (a.player?.full_name ?? "").localeCompare(b.player?.full_name ?? "")
        );
      });
      const pending = playersForTeam.map(toPending);
      const projection = projectedCapAfterExpiringChoices({
        teamId: team.id,
        upcomingSeason,
        contracts: ctx.contractInputs,
        deadCap: ctx.deadCapEntries,
        pending,
        settings: ctx.capSettings,
      });
      const availableCapCents = availableCapForAugust15({
        teamId: team.id,
        upcomingSeason,
        contracts: ctx.contractInputs,
        deadCap: ctx.deadCapEntries,
        settings: ctx.capSettings,
      });
      const augustPreview = processAugust15ForTeam({
        pending,
        availableCapCents,
        settings: ctx.capSettings,
      });
      const canEdit =
        args.isCommissioner ||
        (args.viewerTeamId != null && args.viewerTeamId === team.id);
      return {
        team,
        players: playersForTeam,
        projection,
        availableCapCents,
        augustPreview,
        canEdit,
      } satisfies ExpiringTeamGroup;
    })
    .filter((g): g is ExpiringTeamGroup => g != null);

  const showDeadline =
    ctx.phase === "OFFSEASON" || pendingContracts.length > 0;
  const deadline = showDeadline
    ? nextExpiringDeadline({
        month: ctx.settings?.expiring_decision_month ?? 8,
        day: ctx.settings?.expiring_decision_day ?? 15,
        timeZone: ctx.settings?.league_timezone ?? "America/New_York",
      })
    : null;

  const pendingDecisionCount = rows.filter((r) => r.choice === "pending").length;

  return {
    ctx,
    upcomingSeason,
    endedSeason,
    groups,
    deadline,
    pendingDecisionCount,
  };
}
