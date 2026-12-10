import {
  availableCapForAugust15,
  contractSeasonWindow,
  processAugust15ForTeam,
  type ExpiringProcessResult,
  type PendingExpiringPlayer,
} from "@/lib/rules";
import { createAdminClient } from "@/lib/supabase/admin";
import type {
  Contract,
  ExpiringDecision,
  Json,
  Player,
  Team,
} from "@/lib/supabase/types";
import { loadLeagueContext } from "@/lib/league/load";

export type August15TeamPreview = {
  teamId: string;
  teamName: string;
  availableCapCents: number;
  results: Array<
    ExpiringProcessResult & {
      playerName: string;
      aavCents: number | null;
    }
  >;
  resignCount: number;
  releaseCount: number;
};

export type August15Preview = {
  upcomingSeason: number;
  deadlineMonth: number;
  deadlineDay: number;
  teams: August15TeamPreview[];
  totalResign: number;
  totalRelease: number;
  warnings: string[];
};

async function loadPendingForProcessing() {
  const ctx = await loadLeagueContext();
  const admin = createAdminClient();

  const pendingContracts = ctx.contracts.filter(
    (c) => c.status === "pending_expiring",
  );
  if (!pendingContracts.length) {
    return {
      ctx,
      upcomingSeason: ctx.currentSeason,
      pendingContracts: [] as Contract[],
      decisions: [] as ExpiringDecision[],
      aavByPlayer: new Map<string, number>(),
      playerById: new Map<string, Pick<Player, "id" | "full_name">>(),
      teamById: new Map(ctx.teams.map((t) => [t.id, t])),
    };
  }

  const endedSeason = Math.max(...pendingContracts.map((c) => c.last_season));
  const upcomingSeason = endedSeason + 1;
  const contractIds = pendingContracts.map((c) => c.id);
  const playerIds = [...new Set(pendingContracts.map((c) => c.player_id))];

  const [{ data: decisions }, { data: players }, { data: aavRows }] =
    await Promise.all([
      admin
        .from("expiring_decisions")
        .select("*")
        .eq("season", upcomingSeason)
        .in("contract_id", contractIds),
      admin.from("players").select("id, full_name").in("id", playerIds),
      admin
        .from("aav_values")
        .select("player_id, value_cents, created_at")
        .eq("season", upcomingSeason)
        .in("player_id", playerIds)
        .order("created_at", { ascending: false }),
    ]);

  const aavByPlayer = new Map<string, number>();
  for (const row of aavRows ?? []) {
    if (!aavByPlayer.has(row.player_id)) {
      aavByPlayer.set(row.player_id, row.value_cents);
    }
  }

  return {
    ctx,
    upcomingSeason,
    pendingContracts,
    decisions: (decisions ?? []) as ExpiringDecision[],
    aavByPlayer,
    playerById: new Map(
      ((players ?? []) as Pick<Player, "id" | "full_name">[]).map((p) => [
        p.id,
        p,
      ]),
    ),
    teamById: new Map(ctx.teams.map((t) => [t.id, t as Team])),
  };
}

function buildPendingPlayers(args: {
  pendingContracts: Contract[];
  decisions: ExpiringDecision[];
  aavByPlayer: Map<string, number>;
}): PendingExpiringPlayer[] {
  const decisionByContract = new Map(
    args.decisions.map((d) => [d.contract_id, d]),
  );
  return args.pendingContracts.map((c) => {
    const decision = decisionByContract.get(c.id);
    const choice = decision?.choice ?? "pending";
    return {
      contractId: c.id,
      playerId: c.player_id,
      teamId: c.team_id,
      aavCents: args.aavByPlayer.get(c.player_id) ?? null,
      choice:
        choice === "resign" || choice === "release" ? choice : "pending",
      priority: decision?.priority ?? null,
    };
  });
}

export async function previewAugust15(): Promise<August15Preview> {
  const loaded = await loadPendingForProcessing();
  const warnings: string[] = [];

  if (!loaded.pendingContracts.length) {
    warnings.push(
      "No pending_expiring contracts. Run Start New League Year first (or wait until contracts expire).",
    );
  }

  const pending = buildPendingPlayers(loaded);
  const byTeam = new Map<string, PendingExpiringPlayer[]>();
  for (const p of pending) {
    const list = byTeam.get(p.teamId) ?? [];
    list.push(p);
    byTeam.set(p.teamId, list);
  }

  const teams: August15TeamPreview[] = [];
  let totalResign = 0;
  let totalRelease = 0;

  for (const [teamId, teamPending] of byTeam) {
    const team = loaded.teamById.get(teamId);
    const availableCapCents = availableCapForAugust15({
      teamId,
      upcomingSeason: loaded.upcomingSeason,
      contracts: loaded.ctx.contractInputs,
      deadCap: loaded.ctx.deadCapEntries,
      settings: loaded.ctx.capSettings,
    });
    const results = processAugust15ForTeam({
      pending: teamPending,
      availableCapCents,
      settings: loaded.ctx.capSettings,
    }).map((r) => ({
      ...r,
      playerName:
        loaded.playerById.get(r.playerId)?.full_name ?? r.playerId,
      aavCents: loaded.aavByPlayer.get(r.playerId) ?? null,
    }));
    const resignCount = results.filter((r) => r.action === "resign").length;
    const releaseCount = results.filter((r) => r.action === "release").length;
    totalResign += resignCount;
    totalRelease += releaseCount;
    teams.push({
      teamId,
      teamName: team?.name ?? "Team",
      availableCapCents,
      results,
      resignCount,
      releaseCount,
    });
  }

  teams.sort((a, b) => a.teamName.localeCompare(b.teamName));

  return {
    upcomingSeason: loaded.upcomingSeason,
    deadlineMonth: loaded.ctx.settings?.expiring_decision_month ?? 8,
    deadlineDay: loaded.ctx.settings?.expiring_decision_day ?? 15,
    teams,
    totalResign,
    totalRelease,
    warnings,
  };
}

export async function runAugust15(args: {
  actorId: string;
}): Promise<{
  upcomingSeason: number;
  resignCount: number;
  releaseCount: number;
  results: August15TeamPreview[];
}> {
  const preview = await previewAugust15();
  if (!preview.teams.length) {
    return {
      upcomingSeason: preview.upcomingSeason,
      resignCount: 0,
      releaseCount: 0,
      results: [],
    };
  }

  const admin = createAdminClient();
  const loaded = await loadPendingForProcessing();
  const settings = loaded.ctx.capSettings;
  const nowIso = new Date().toISOString();
  let resignCount = 0;
  let releaseCount = 0;

  const contractById = new Map(
    loaded.pendingContracts.map((c) => [c.id, c]),
  );

  for (const team of preview.teams) {
    for (const result of team.results) {
      const old = contractById.get(result.contractId);
      if (!old) continue;

      if (result.action === "resign" && result.salaryCents != null) {
        const window = contractSeasonWindow(
          loaded.upcomingSeason,
          settings.contractLengthSeasons,
        );
        const { error: expireError } = await admin
          .from("contracts")
          .update({
            status: "expired",
            ended_at: nowIso,
            updated_at: nowIso,
          })
          .eq("id", old.id)
          .eq("status", "pending_expiring");
        if (expireError) throw new Error(expireError.message);

        const { error: insertError } = await admin.from("contracts").insert({
          player_id: old.player_id,
          team_id: old.team_id,
          salary_cents: result.salaryCents,
          first_season: window.firstSeason,
          last_season: window.lastSeason,
          acquisition_type: "aav_resign",
          status: "active",
          on_ir: old.on_ir,
          notes: `AAV re-sign from August 15 processing (${loaded.upcomingSeason})`,
          source_transaction_id: `aav_resign:${old.id}:${loaded.upcomingSeason}`,
        });
        if (insertError) throw new Error(insertError.message);

        await admin
          .from("expiring_decisions")
          .update({
            choice: "resign",
            decided_by: args.actorId,
            decided_at: nowIso,
          })
          .eq("contract_id", old.id)
          .eq("season", loaded.upcomingSeason);

        resignCount += 1;
      } else if (result.action === "release") {
        const { error } = await admin
          .from("contracts")
          .update({
            status: "released",
            ended_at: nowIso,
            updated_at: nowIso,
            notes: old.notes
              ? `${old.notes}\nReleased by August 15 processing — drop in Sleeper.`
              : "Released by August 15 processing — drop in Sleeper.",
          })
          .eq("id", old.id)
          .eq("status", "pending_expiring");
        if (error) throw new Error(error.message);

        await admin
          .from("expiring_decisions")
          .update({
            choice: "release",
            decided_by: args.actorId,
            decided_at: nowIso,
          })
          .eq("contract_id", old.id)
          .eq("season", loaded.upcomingSeason);

        releaseCount += 1;
      }
    }
  }

  // Notify affected owners + commissioner (in-app; email Phase 9)
  const { data: owners } = await admin
    .from("profiles")
    .select("id, team_id")
    .in(
      "team_id",
      preview.teams.map((t) => t.teamId),
    );
  const { data: commissioners } = await admin
    .from("profiles")
    .select("id")
    .eq("role", "commissioner");

  const notifications: Array<{
    user_id: string;
    kind: string;
    title: string;
    body: string;
    href: string;
    payload: Json;
  }> = [];

  for (const team of preview.teams) {
    const released = team.results.filter((r) => r.action === "release");
    const ownerIds = (owners ?? [])
      .filter((o) => o.team_id === team.teamId)
      .map((o) => o.id);
    for (const userId of ownerIds) {
      notifications.push({
        user_id: userId,
        kind: "august_15_results",
        title: `August 15 results — ${team.teamName}`,
        body: `${team.resignCount} re-signed, ${team.releaseCount} released. Drop released players in Sleeper.`,
        href: "/expiring",
        payload: {
          team_id: team.teamId,
          released_player_ids: released.map((r) => r.playerId),
        },
      });
    }
  }

  for (const c of commissioners ?? []) {
    notifications.push({
      user_id: c.id,
      kind: "august_15_results",
      title: "August 15 processing complete",
      body: `${resignCount} re-signed, ${releaseCount} released across the league.`,
      href: "/commissioner/august-15",
      payload: { resign_count: resignCount, release_count: releaseCount },
    });
  }

  if (notifications.length) {
    await admin.from("notifications").insert(notifications);
  }

  return {
    upcomingSeason: loaded.upcomingSeason,
    resignCount,
    releaseCount,
    results: preview.teams,
  };
}
