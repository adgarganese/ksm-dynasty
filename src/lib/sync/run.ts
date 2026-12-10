import {
  deliverNotifications,
  listCommissionerIds,
  maybeSendExpiringReminders,
} from "@/lib/notifications";
import {
  fetchAllLeagueTransactions,
  fetchLeagueRosters,
  fetchLeagueUsers,
  fetchTradedPicks,
} from "@/lib/sleeper/api";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/lib/supabase/types";
import { loadSyncContext } from "@/lib/sync/context";
import { processRookieDrafts } from "@/lib/sync/drafts";
import { syncDraftPicks } from "@/lib/sync/picks";
import {
  ensurePlayersExist,
  refreshPlayerDatabase,
} from "@/lib/sync/players";
import {
  findRosterDiscrepancies,
  persistDiscrepancies,
  updateIrFlags,
} from "@/lib/sync/reconcile";
import {
  buildRosterPresence,
  rosterIdToTeamId,
  upsertTeamsFromSleeper,
} from "@/lib/sync/teams";
import { processSleeperTransactions } from "@/lib/sync/transactions";
import type { SyncCounts, SyncResult, SyncTriggerSource } from "@/lib/sync/types";
import { recomputeViolations } from "@/lib/sync/violations";

const PLAYERS_STALE_MS = 24 * 60 * 60 * 1000;

async function playersRefreshIsStale(): Promise<boolean> {
  const admin = createAdminClient();
  const { data: explicit } = await admin
    .from("sync_runs")
    .select("finished_at, counts, trigger_source")
    .eq("status", "success")
    .order("finished_at", { ascending: false })
    .limit(30);

  const hit = (explicit ?? []).find((row) => {
    if (row.trigger_source === "players_cron") return true;
    const counts = row.counts as SyncCounts | null;
    return typeof counts?.playersUpserted === "number";
  });

  if (!hit?.finished_at) return true;
  const age = Date.now() - new Date(hit.finished_at).getTime();
  return !Number.isFinite(age) || age > PLAYERS_STALE_MS;
}

export async function runPlayerDatabaseSync(args: {
  triggerSource: SyncTriggerSource;
  actorLabel: string;
}): Promise<SyncResult> {
  const admin = createAdminClient();
  const { data: run, error } = await admin
    .from("sync_runs")
    .insert({
      status: "running",
      trigger_source: args.triggerSource,
      counts: {},
    })
    .select("*")
    .single();
  if (error || !run) throw new Error(error?.message ?? "Failed to start sync run");

  try {
    const playersUpserted = await refreshPlayerDatabase();
    const counts: SyncCounts = { playersUpserted };
    const finishedAt = new Date().toISOString();
    const { data: finished, error: finishError } = await admin
      .from("sync_runs")
      .update({
        status: "success",
        finished_at: finishedAt,
        counts: counts as unknown as Json,
      })
      .eq("id", run.id)
      .select("*")
      .single();
    if (finishError || !finished) {
      throw new Error(finishError?.message ?? "Failed to finish sync run");
    }
    return {
      syncRunId: finished.id,
      status: "success",
      counts,
      finishedAt,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Player sync failed";
    const finishedAt = new Date().toISOString();
    await admin
      .from("sync_runs")
      .update({
        status: "failed",
        finished_at: finishedAt,
        error_message: message,
      })
      .eq("id", run.id);
    return {
      syncRunId: run.id,
      status: "failed",
      counts: {},
      errorMessage: message,
      finishedAt,
    };
  }
}

export async function runLeagueSync(args: {
  triggerSource: SyncTriggerSource;
  actorLabel: string;
  refreshPlayersIfStale?: boolean;
  leagueIdOverride?: string | null;
}): Promise<SyncResult> {
  const admin = createAdminClient();
  const { data: run, error } = await admin
    .from("sync_runs")
    .insert({
      status: "running",
      trigger_source: args.triggerSource,
      counts: {},
    })
    .select("*")
    .single();
  if (error || !run) throw new Error(error?.message ?? "Failed to start sync run");

  const counts: SyncCounts = {};

  try {
    if (args.refreshPlayersIfStale !== false) {
      const stale = await playersRefreshIsStale();
      if (stale) {
        counts.playersUpserted = await refreshPlayerDatabase();
      }
    }

    const ctx = await loadSyncContext({
      triggerSource: args.triggerSource,
      actorLabel: args.actorLabel,
      leagueIdOverride: args.leagueIdOverride,
    });

    const [users, rosters, tradedPicks] = await Promise.all([
      fetchLeagueUsers(ctx.leagueId),
      fetchLeagueRosters(ctx.leagueId),
      fetchTradedPicks(ctx.leagueId),
    ]);

    if (!users || !rosters) {
      throw new Error("Sleeper returned empty users or rosters.");
    }

    const { teams, upserted } = await upsertTeamsFromSleeper({
      users,
      rosters,
    });
    counts.teamsUpserted = upserted;

    const rosterToTeam = rosterIdToTeamId(teams);
    const presence = buildRosterPresence(rosters, rosterToTeam);

    // Ensure every rostered player has a row before reconcile
    const allPlayerIds = presence.flatMap((p) => [...p.allOnRoster]);
    await ensurePlayersExist(allPlayerIds);

    counts.picksUpserted = await syncDraftPicks({
      teams,
      tradedPicks,
      ctx,
    });

    const maxRound = Math.max(18, ctx.currentWeek + 1);
    const transactions = await fetchAllLeagueTransactions(
      ctx.leagueId,
      maxRound,
    );
    const txnCounts = await processSleeperTransactions({
      transactions,
      ctx,
      rosterToTeam,
    });
    Object.assign(counts, txnCounts);

    const draftCounts = await processRookieDrafts({
      ctx,
      rosterToTeam,
      teamCount: ctx.settings.team_count,
    });
    Object.assign(counts, draftCounts);

    counts.irUpdated = await updateIrFlags(presence);

    const { data: activeContracts, error: acErr } = await admin
      .from("contracts")
      .select("id, team_id, player_id, on_ir")
      .eq("status", "active");
    if (acErr) throw new Error(acErr.message);

    const discrepancyDrafts = findRosterDiscrepancies({
      presence,
      activeContracts: (activeContracts ?? []).map((c) => ({
        id: c.id,
        teamId: c.team_id,
        playerId: c.player_id,
        onIr: c.on_ir,
      })),
    });
    const disc = await persistDiscrepancies(discrepancyDrafts);
    counts.discrepanciesCreated = disc.created;
    counts.discrepanciesOpen = disc.open;

    const teamNames = new Map(teams.map((t) => [t.id, t.name]));
    const viol = await recomputeViolations({
      teamIds: teams.map((t) => t.id),
      season: ctx.seasonYear,
      settings: ctx.capSettings,
      teamNames,
    });
    counts.violationsOpened = viol.opened;
    counts.violationsResolved = viol.resolved;
    counts.notificationsCreated =
      (counts.notificationsCreated ?? 0) + viol.notified;

    // At most one discrepancy email per sync when new items appear.
    if (disc.created > 0) {
      const commissionerIds = await listCommissionerIds();
      const batch = await deliverNotifications(
        commissionerIds.map((userId) => ({
          userId,
          kind: "discrepancy_batch" as const,
          title: `${disc.created} new sync discrepanc${disc.created === 1 ? "y" : "ies"}`,
          body: `${disc.open} open total. Review suggested fixes on the sync page.`,
          href: "/commissioner/sync",
          payload: {
            created: disc.created,
            open: disc.open,
            sync_run_id: run.id,
          },
        })),
      );
      counts.notificationsCreated =
        (counts.notificationsCreated ?? 0) + batch.created;
    }

    const reminders = await maybeSendExpiringReminders({
      phase: ctx.phase,
      deadlineMonth: ctx.settings.expiring_decision_month,
      deadlineDay: ctx.settings.expiring_decision_day,
      timeZone: ctx.settings.league_timezone,
    });
    counts.remindersSent = reminders.sent7d + reminders.sent1d;
    counts.notificationsCreated =
      (counts.notificationsCreated ?? 0) + (counts.remindersSent ?? 0);

    const finishedAt = new Date().toISOString();
    const { error: finishError } = await admin
      .from("sync_runs")
      .update({
        status: "success",
        finished_at: finishedAt,
        counts: counts as unknown as Json,
      })
      .eq("id", run.id);
    if (finishError) throw new Error(finishError.message);

    await admin.from("audit_log").insert({
      actor_label: args.actorLabel,
      action: "sync_completed",
      entity_type: "sync_run",
      entity_id: run.id,
      after_value: counts as unknown as Json,
      reason: args.triggerSource,
    });

    return {
      syncRunId: run.id,
      status: "success",
      counts,
      finishedAt,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "League sync failed";
    const finishedAt = new Date().toISOString();
    await admin
      .from("sync_runs")
      .update({
        status: "failed",
        finished_at: finishedAt,
        error_message: message,
        counts: counts as unknown as Json,
      })
      .eq("id", run.id);
    return {
      syncRunId: run.id,
      status: "failed",
      counts,
      errorMessage: message,
      finishedAt,
    };
  }
}
