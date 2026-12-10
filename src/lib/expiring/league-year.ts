import { contractsExpiringAfterSeason } from "@/lib/rules";
import { createAdminClient } from "@/lib/supabase/admin";
import type {
  Contract,
  DeadCap,
  DraftPick,
  LeagueSettings,
  Season,
  Team,
} from "@/lib/supabase/types";
import { findRolloverLeagueId, verifyLeagueId } from "./find-league";

export type NewLeagueYearPreview = {
  endedSeason: number;
  upcomingSeason: number;
  currentPhase: Season["phase"];
  expiringContractCount: number;
  expiringByTeam: Array<{ teamId: string; teamName: string; count: number }>;
  deadCapRowsToClear: number;
  deadCapCentsToClear: number;
  draftPickSeasonsToEnsure: number[];
  draftPicksMissing: number;
  oldSleeperLeagueId: string | null;
  suggestedSleeperLeagueId: string | null;
  sleeperCandidates: Array<{ leagueId: string; name: string; season: string }>;
  sleeperLookupNote: string | null;
  warnings: string[];
};

export type NewLeagueYearResult = {
  upcomingSeason: number;
  expiringMarked: number;
  decisionsCreated: number;
  deadCapCleared: number;
  draftPicksCreated: number;
  sleeperLeagueId: string | null;
};

async function loadYearContext() {
  const admin = createAdminClient();
  const [
    { data: settings },
    { data: season },
    { data: teams },
    { data: contracts },
    { data: deadCap },
  ] = await Promise.all([
    admin.from("league_settings").select("*").maybeSingle(),
    admin.from("seasons").select("*").eq("is_current", true).maybeSingle(),
    admin.from("teams").select("*").order("name"),
    admin
      .from("contracts")
      .select("*")
      .in("status", ["active", "pending_expiring"]),
    admin.from("dead_cap").select("*"),
  ]);

  if (!settings) {
    throw new Error("league_settings missing. Run migrations/seed first.");
  }
  if (!season) {
    throw new Error("No current season. Run seed or sync first.");
  }

  return {
    admin,
    settings: settings as LeagueSettings,
    season: season as Season,
    teams: (teams ?? []) as Team[],
    contracts: (contracts ?? []) as Contract[],
    deadCap: (deadCap ?? []) as DeadCap[],
  };
}

export async function previewNewLeagueYear(): Promise<NewLeagueYearPreview> {
  const { settings, season, teams, contracts, deadCap } =
    await loadYearContext();

  const endedSeason = season.season;
  const upcomingSeason = endedSeason + 1;
  const warnings: string[] = [];

  if (season.phase === "IN_SEASON") {
    warnings.push(
      "Current season is still marked IN_SEASON. Start New League Year is meant for after the championship (offseason).",
    );
  }

  const alreadyPending = contracts.filter((c) => c.status === "pending_expiring");
  if (alreadyPending.length > 0) {
    warnings.push(
      `${alreadyPending.length} contract(s) are already pending_expiring. Re-running will keep them pending and refresh decisions for ${upcomingSeason}.`,
    );
  }

  const expiringIds = new Set(
    contractsExpiringAfterSeason(
      contracts.map((c) => ({
        id: c.id,
        lastSeason: c.last_season,
        status: c.status,
      })),
      endedSeason,
    ),
  );

  const teamName = new Map(teams.map((t) => [t.id, t.name]));
  const byTeam = new Map<string, number>();
  for (const c of contracts) {
    if (!expiringIds.has(c.id)) continue;
    byTeam.set(c.team_id, (byTeam.get(c.team_id) ?? 0) + 1);
  }

  const deadForEnded = deadCap.filter((d) => d.season === endedSeason);
  const window = settings.draft_pick_window_seasons ?? 3;
  const draftPickSeasonsToEnsure = Array.from(
    { length: window },
    (_, i) => upcomingSeason + i,
  );

  const admin = createAdminClient();
  const { data: existingPicks } = await admin
    .from("draft_picks")
    .select("season, round, original_team_id")
    .in("season", draftPickSeasonsToEnsure);
  const pickKeys = new Set(
    (existingPicks ?? []).map(
      (p) => `${p.season}:${p.round}:${p.original_team_id}`,
    ),
  );
  const rounds = settings.rookie_draft_rounds ?? 5;
  let draftPicksMissing = 0;
  for (const team of teams) {
    for (const seasonYear of draftPickSeasonsToEnsure) {
      for (let round = 1; round <= rounds; round += 1) {
        const key = `${seasonYear}:${round}:${team.id}`;
        if (!pickKeys.has(key)) draftPicksMissing += 1;
      }
    }
  }

  const sleeperUserIds = teams
    .map((t) => t.sleeper_owner_id)
    .filter((id): id is string => Boolean(id));

  let suggestedSleeperLeagueId: string | null = null;
  let sleeperCandidates: NewLeagueYearPreview["sleeperCandidates"] = [];
  let sleeperLookupNote: string | null = null;

  if (settings.sleeper_league_id) {
    const lookup = await findRolloverLeagueId({
      oldLeagueId: settings.sleeper_league_id,
      upcomingSeason,
      sleeperUserIds,
    });
    suggestedSleeperLeagueId = lookup.suggestedLeagueId;
    sleeperCandidates = lookup.candidates;
    sleeperLookupNote = lookup.error ?? null;
  } else {
    sleeperLookupNote =
      "No Sleeper league ID stored yet — enter the new season's ID manually (or leave blank for local seed).";
  }

  return {
    endedSeason,
    upcomingSeason,
    currentPhase: season.phase,
    expiringContractCount: expiringIds.size,
    expiringByTeam: [...byTeam.entries()]
      .map(([teamId, count]) => ({
        teamId,
        teamName: teamName.get(teamId) ?? "Team",
        count,
      }))
      .sort((a, b) => a.teamName.localeCompare(b.teamName)),
    deadCapRowsToClear: deadForEnded.length,
    deadCapCentsToClear: deadForEnded.reduce((s, d) => s + d.amount_cents, 0),
    draftPickSeasonsToEnsure,
    draftPicksMissing,
    oldSleeperLeagueId: settings.sleeper_league_id,
    suggestedSleeperLeagueId,
    sleeperCandidates,
    sleeperLookupNote,
    warnings,
  };
}

export async function runNewLeagueYear(args: {
  actorId: string;
  sleeperLeagueIdOverride?: string | null;
  confirmEndedSeason: number;
}): Promise<NewLeagueYearResult> {
  const { admin, settings, season, teams, contracts, deadCap } =
    await loadYearContext();

  if (args.confirmEndedSeason !== season.season) {
    throw new Error(
      `Season mismatch: preview was for ${args.confirmEndedSeason}, current is ${season.season}.`,
    );
  }

  const endedSeason = season.season;
  const upcomingSeason = endedSeason + 1;

  let sleeperLeagueId =
    args.sleeperLeagueIdOverride?.trim() ||
    settings.sleeper_league_id?.trim() ||
    null;

  if (args.sleeperLeagueIdOverride?.trim()) {
    const verified = await verifyLeagueId(args.sleeperLeagueIdOverride);
    if (!verified.ok) {
      throw new Error(verified.error);
    }
    sleeperLeagueId = verified.league.leagueId;
  } else if (!sleeperLeagueId && settings.sleeper_league_id) {
    const lookup = await findRolloverLeagueId({
      oldLeagueId: settings.sleeper_league_id,
      upcomingSeason,
      sleeperUserIds: teams
        .map((t) => t.sleeper_owner_id)
        .filter((id): id is string => Boolean(id)),
    });
    sleeperLeagueId = lookup.suggestedLeagueId;
  }

  const expiringIds = contractsExpiringAfterSeason(
    contracts.map((c) => ({
      id: c.id,
      lastSeason: c.last_season,
      status: c.status,
    })),
    endedSeason,
  );

  const nowIso = new Date().toISOString();

  // 1) Mark expiring contracts pending
  let expiringMarked = 0;
  if (expiringIds.length) {
    const { error } = await admin
      .from("contracts")
      .update({ status: "pending_expiring", updated_at: nowIso })
      .in("id", expiringIds)
      .eq("status", "active");
    if (error) throw new Error(error.message);
    expiringMarked = expiringIds.length;
  }

  // Also include already-pending for decision upsert
  const pendingIds = [
    ...new Set([
      ...expiringIds,
      ...contracts
        .filter((c) => c.status === "pending_expiring")
        .map((c) => c.id),
    ]),
  ];

  // 2) Create / refresh expiring_decisions (default re-sign)
  let decisionsCreated = 0;
  if (pendingIds.length) {
    const rows = pendingIds.map((contractId) => ({
      contract_id: contractId,
      season: upcomingSeason,
      choice: "resign" as const,
      priority: null,
      decided_by: null,
      decided_at: null,
    }));
    const { error } = await admin.from("expiring_decisions").upsert(rows, {
      onConflict: "contract_id,season",
      ignoreDuplicates: false,
    });
    if (error) throw new Error(error.message);
    decisionsCreated = rows.length;
  }

  // 3) Clear previous-season dead cap
  const deadIds = deadCap
    .filter((d) => d.season === endedSeason)
    .map((d) => d.id);
  let deadCapCleared = 0;
  if (deadIds.length) {
    const { error } = await admin.from("dead_cap").delete().in("id", deadIds);
    if (error) throw new Error(error.message);
    deadCapCleared = deadIds.length;
  }

  // 4) Advance season
  await admin
    .from("seasons")
    .update({ is_current: false, phase: "OFFSEASON", ends_at: nowIso })
    .eq("id", season.id);

  const { data: existingUpcoming } = await admin
    .from("seasons")
    .select("*")
    .eq("season", upcomingSeason)
    .maybeSingle();

  if (existingUpcoming) {
    const { error } = await admin
      .from("seasons")
      .update({
        is_current: true,
        phase: "OFFSEASON",
        sleeper_league_id: sleeperLeagueId,
        starts_at: nowIso,
      })
      .eq("id", existingUpcoming.id);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await admin.from("seasons").insert({
      season: upcomingSeason,
      sleeper_league_id: sleeperLeagueId,
      phase: "OFFSEASON",
      is_current: true,
      starts_at: nowIso,
    });
    if (error) throw new Error(error.message);
  }

  await admin
    .from("seasons")
    .update({ is_current: false })
    .neq("season", upcomingSeason)
    .eq("is_current", true);

  // 5) Update settings league ID when we have one
  if (sleeperLeagueId) {
    const { error } = await admin
      .from("league_settings")
      .update({ sleeper_league_id: sleeperLeagueId })
      .eq("id", settings.id);
    if (error) throw new Error(error.message);
  }

  // 6) Roll draft pick window forward
  const window = settings.draft_pick_window_seasons ?? 3;
  const seasonsNeeded = Array.from(
    { length: window },
    (_, i) => upcomingSeason + i,
  );
  const rounds = settings.rookie_draft_rounds ?? 5;
  const { data: existingPicks } = await admin
    .from("draft_picks")
    .select("season, round, original_team_id")
    .in("season", seasonsNeeded);
  const pickKeys = new Set(
    (existingPicks as Pick<
      DraftPick,
      "season" | "round" | "original_team_id"
    >[] | null)?.map(
      (p) => `${p.season}:${p.round}:${p.original_team_id}`,
    ) ?? [],
  );

  const toInsert: Array<{
    season: number;
    round: number;
    original_team_id: string;
    current_team_id: string;
  }> = [];
  for (const team of teams) {
    for (const seasonYear of seasonsNeeded) {
      for (let round = 1; round <= rounds; round += 1) {
        const key = `${seasonYear}:${round}:${team.id}`;
        if (!pickKeys.has(key)) {
          toInsert.push({
            season: seasonYear,
            round,
            original_team_id: team.id,
            current_team_id: team.id,
          });
        }
      }
    }
  }

  let draftPicksCreated = 0;
  if (toInsert.length) {
    const { error } = await admin.from("draft_picks").insert(toInsert);
    if (error) throw new Error(error.message);
    draftPicksCreated = toInsert.length;
  }

  // 7) Notify owners with pending decisions (in-app + email)
  if (pendingIds.length) {
    const pendingTeamIds = [
      ...new Set(
        contracts
          .filter((c) => pendingIds.includes(c.id))
          .map((c) => c.team_id),
      ),
    ];
    const { deliverNotifications, listOwnerIdsForTeams } = await import(
      "@/lib/notifications"
    );
    const owners = await listOwnerIdsForTeams(pendingTeamIds);
    if (owners.length) {
      await deliverNotifications(
        owners.map((o) => ({
          userId: o.id,
          kind: "expiring_contracts_available" as const,
          title: "Expiring contracts need decisions",
          body: `Re-sign or release before August 15 for the ${upcomingSeason} season.`,
          href: "/expiring",
          payload: { upcoming_season: upcomingSeason },
        })),
      );
    }
  }

  return {
    upcomingSeason,
    expiringMarked,
    decisionsCreated,
    deadCapCleared,
    draftPicksCreated,
    sleeperLeagueId,
  };
}
