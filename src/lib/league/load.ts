import {
  teamCapSnapshot,
  threeYearOutlook,
  type CapSettings,
  type ContractInput,
  type DeadCapEntry,
  type RookieScaleSlot,
  type TeamCapSnapshot,
} from "@/lib/rules";
import { createClient } from "@/lib/supabase/server";
import type {
  Contract,
  DeadCap,
  DraftPick,
  LeagueSettings,
  Player,
  RookieScale,
  Season,
  Team,
  Violation,
} from "@/lib/supabase/types";
import { contractToInput, deadCapToEntry } from "./map";
import { capSettingsFromRow } from "./settings";

export type LeagueContext = {
  settings: LeagueSettings | null;
  capSettings: CapSettings;
  season: Season | null;
  currentSeason: number;
  phase: Season["phase"];
  teams: Team[];
  contracts: Contract[];
  contractInputs: ContractInput[];
  deadCap: DeadCap[];
  deadCapEntries: DeadCapEntry[];
  rookieScale: RookieScale[];
  rookieScaleSlots: RookieScaleSlot[];
};

export async function loadLeagueContext(): Promise<LeagueContext> {
  const supabase = await createClient();
  const [
    { data: settings },
    { data: season },
    { data: teams },
    { data: contracts },
    { data: deadCap },
    { data: rookieScale },
  ] = await Promise.all([
    supabase.from("league_settings").select("*").maybeSingle(),
    supabase.from("seasons").select("*").eq("is_current", true).maybeSingle(),
    supabase.from("teams").select("*").order("name"),
    supabase
      .from("contracts")
      .select("*")
      .in("status", ["active", "pending_expiring"]),
    supabase.from("dead_cap").select("*"),
    supabase
      .from("rookie_scale")
      .select("*")
      .order("round")
      .order("pick_in_round", { ascending: true, nullsFirst: false }),
  ]);

  const contractRows = contracts ?? [];
  const deadRows = deadCap ?? [];
  const scaleRows = rookieScale ?? [];
  const currentSeason = season?.season ?? new Date().getFullYear();

  return {
    settings: settings ?? null,
    capSettings: capSettingsFromRow(settings),
    season: season ?? null,
    currentSeason,
    phase: season?.phase ?? "OFFSEASON",
    teams: teams ?? [],
    contracts: contractRows,
    contractInputs: contractRows.map(contractToInput),
    deadCap: deadRows,
    deadCapEntries: deadRows.map(deadCapToEntry),
    rookieScale: scaleRows,
    rookieScaleSlots: scaleRows.map((r) => ({
      round: r.round,
      pickInRound: r.pick_in_round,
      salaryCents: r.salary_cents,
    })),
  };
}

export type TeamCapRow = {
  team: Team;
  snapshot: TeamCapSnapshot;
  outlook: TeamCapSnapshot[];
};

export function buildTeamCapRows(ctx: LeagueContext): TeamCapRow[] {
  return ctx.teams.map((team) => {
    const snapshot = teamCapSnapshot({
      teamId: team.id,
      season: ctx.currentSeason,
      contracts: ctx.contractInputs,
      deadCap: ctx.deadCapEntries,
      settings: ctx.capSettings,
    });
    const outlook = threeYearOutlook({
      teamId: team.id,
      currentSeason: ctx.currentSeason,
      contracts: ctx.contractInputs,
      deadCap: ctx.deadCapEntries,
      settings: ctx.capSettings,
    });
    return { team, snapshot, outlook };
  });
}

export async function loadOpenViolations(season: number): Promise<Violation[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("violations")
    .select("*")
    .eq("status", "open")
    .eq("season", season)
    .order("opened_at", { ascending: false });
  return data ?? [];
}

export type ContractWithPlayer = Contract & {
  player: Pick<
    Player,
    "id" | "full_name" | "position" | "nfl_team" | "status"
  > | null;
};

async function attachPlayersToContracts(
  rows: Contract[],
): Promise<ContractWithPlayer[]> {
  const supabase = await createClient();
  const playerIds = [...new Set(rows.map((c) => c.player_id))];
  const { data: players } =
    playerIds.length > 0
      ? await supabase
          .from("players")
          .select("id, full_name, position, nfl_team, status")
          .in("id", playerIds)
      : {
          data: [] as Pick<
            Player,
            "id" | "full_name" | "position" | "nfl_team" | "status"
          >[],
        };
  const byId = new Map((players ?? []).map((p) => [p.id, p]));
  return rows.map((c) => ({
    ...c,
    player: byId.get(c.player_id) ?? null,
  }));
}

export async function loadTeamContracts(
  teamId: string,
): Promise<ContractWithPlayer[]> {
  const supabase = await createClient();
  const { data: contracts } = await supabase
    .from("contracts")
    .select("*")
    .eq("team_id", teamId)
    .in("status", ["active", "pending_expiring"])
    .order("salary_cents", { ascending: false });
  return attachPlayersToContracts(contracts ?? []);
}

export async function loadActiveContractsWithPlayers(): Promise<
  ContractWithPlayer[]
> {
  const supabase = await createClient();
  const { data: contracts } = await supabase
    .from("contracts")
    .select("*")
    .in("status", ["active", "pending_expiring"])
    .order("salary_cents", { ascending: false });
  return attachPlayersToContracts(contracts ?? []);
}

export async function loadTeamDeadCap(
  teamId: string,
  season: number,
): Promise<(DeadCap & { player: Pick<Player, "full_name"> | null })[]> {
  const supabase = await createClient();
  const { data: deadRows } = await supabase
    .from("dead_cap")
    .select("*")
    .eq("team_id", teamId)
    .eq("season", season)
    .order("created_at", { ascending: false });
  const rows = deadRows ?? [];
  const playerIds = [
    ...new Set(
      rows.map((d) => d.player_id).filter((id): id is string => Boolean(id)),
    ),
  ];
  const { data: players } =
    playerIds.length > 0
      ? await supabase
          .from("players")
          .select("id, full_name")
          .in("id", playerIds)
      : { data: [] as Pick<Player, "id" | "full_name">[] };
  const byId = new Map((players ?? []).map((p) => [p.id, p]));
  return rows.map((d) => ({
    ...d,
    player: d.player_id ? (byId.get(d.player_id) ?? null) : null,
  }));
}

export type DraftPickWithTeams = DraftPick & {
  original_team: Pick<Team, "id" | "name"> | null;
  current_team: Pick<Team, "id" | "name"> | null;
};

export async function loadDraftPicks(
  seasons: number[],
): Promise<DraftPickWithTeams[]> {
  const supabase = await createClient();
  const [{ data: picks }, { data: teams }] = await Promise.all([
    supabase
      .from("draft_picks")
      .select("*")
      .in("season", seasons)
      .order("season")
      .order("round")
      .order("pick_in_round", { ascending: true }),
    supabase.from("teams").select("id, name"),
  ]);
  const byId = new Map((teams ?? []).map((t) => [t.id, t]));
  return (picks ?? []).map((pick) => ({
    ...pick,
    original_team: byId.get(pick.original_team_id) ?? null,
    current_team: byId.get(pick.current_team_id) ?? null,
  }));
}

export async function loadTeamDraftPicks(
  teamId: string,
  seasons: number[],
): Promise<DraftPickWithTeams[]> {
  const all = await loadDraftPicks(seasons);
  return all.filter((p) => p.current_team_id === teamId);
}
