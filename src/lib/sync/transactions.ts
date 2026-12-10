import {
  calculateDeadCapOnRelease,
  createFreeAgentContract,
  moveContractToTeam,
  shouldProcessTransaction,
} from "@/lib/rules";
import {
  msToIso,
  sleeperBidDollarsToCents,
} from "@/lib/sleeper/normalize";
import type { SleeperTransaction } from "@/lib/sleeper/types";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Contract, Json } from "@/lib/supabase/types";
import { ensurePlayersExist } from "@/lib/sync/players";
import type { SyncContext, SyncCounts } from "@/lib/sync/types";

function asJson(value: unknown): Json {
  return value as Json;
}

function sortTransactions(txns: SleeperTransaction[]): SleeperTransaction[] {
  return [...txns].sort((a, b) => {
    const aTime = a.status_updated ?? a.created ?? 0;
    const bTime = b.status_updated ?? b.created ?? 0;
    if (aTime !== bTime) return aTime - bTime;
    return a.transaction_id.localeCompare(b.transaction_id);
  });
}

async function markProcessed(args: {
  sleeperTransactionId: string;
  leagueId: string;
  type: string;
  status: string;
  occurredAt: string | null;
  payload: SleeperTransaction;
  ignoredReason?: string | null;
}) {
  const admin = createAdminClient();
  const { error } = await admin.from("transactions_processed").upsert(
    {
      sleeper_transaction_id: args.sleeperTransactionId,
      sleeper_league_id: args.leagueId,
      transaction_type: args.type,
      transaction_status: args.status,
      occurred_at: args.occurredAt,
      payload: asJson(args.payload),
      ignored_reason: args.ignoredReason ?? null,
      processed_at: new Date().toISOString(),
    },
    { onConflict: "sleeper_transaction_id" },
  );
  if (error) throw new Error(error.message);
}

async function findActiveContract(
  playerId: string,
  teamId?: string,
): Promise<Contract | null> {
  const admin = createAdminClient();
  let query = admin
    .from("contracts")
    .select("*")
    .eq("player_id", playerId)
    .eq("status", "active")
    .limit(1);
  if (teamId) query = query.eq("team_id", teamId);
  const { data, error } = await query.maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

async function releaseContract(args: {
  contract: Contract;
  ctx: SyncContext;
  sourceTransactionId: string;
}): Promise<{ deadCapCreated: boolean }> {
  const admin = createAdminClient();
  const dead = calculateDeadCapOnRelease({
    phase: args.ctx.phase,
    acquisitionType: args.contract.acquisition_type,
    salaryCents: args.contract.salary_cents,
    settings: args.ctx.capSettings,
  });

  const { error } = await admin
    .from("contracts")
    .update({
      status: "released",
      ended_at: new Date().toISOString(),
    })
    .eq("id", args.contract.id)
    .eq("status", "active");
  if (error) throw new Error(error.message);

  await admin.from("audit_log").insert({
    actor_label: args.ctx.actorLabel,
    action: "contract_released",
    entity_type: "contract",
    entity_id: args.contract.id,
    before_value: asJson(args.contract),
    after_value: asJson({ status: "released" }),
    reason: `Sleeper drop txn ${args.sourceTransactionId}`,
  });

  if (dead.applies && dead.amountCents > 0) {
    const { error: deadError } = await admin.from("dead_cap").insert({
      team_id: args.contract.team_id,
      season: args.ctx.seasonYear,
      amount_cents: dead.amountCents,
      player_id: args.contract.player_id,
      contract_id: args.contract.id,
      reason: dead.reason,
    });
    if (deadError) throw new Error(deadError.message);
    return { deadCapCreated: true };
  }

  return { deadCapCreated: false };
}

async function createFaContract(args: {
  playerId: string;
  teamId: string;
  bidCents: number | null;
  txnId: string;
  ctx: SyncContext;
}): Promise<void> {
  const admin = createAdminClient();
  const existing = await findActiveContract(args.playerId);
  if (existing) {
    // Already rostered somehow — leave for discrepancy queue
    return;
  }

  const draft = createFreeAgentContract({
    id: crypto.randomUUID(),
    teamId: args.teamId,
    playerId: args.playerId,
    bidCents: args.bidCents,
    phase: args.ctx.phase,
    currentSeason: args.ctx.seasonYear,
    upcomingSeason: args.ctx.upcomingSeason,
    sourceTransactionId: args.txnId,
    settings: args.ctx.capSettings,
  });

  const { error } = await admin.from("contracts").insert({
    player_id: draft.playerId,
    team_id: draft.teamId,
    salary_cents: draft.salaryCents,
    first_season: draft.firstSeason,
    last_season: draft.lastSeason,
    acquisition_type: draft.acquisitionType,
    status: "active",
    source_transaction_id: draft.sourceTransactionId,
    on_ir: false,
  });
  if (error) throw new Error(error.message);

  await admin.from("audit_log").insert({
    actor_label: args.ctx.actorLabel,
    action: "contract_created",
    entity_type: "contract",
    entity_id: draft.playerId,
    after_value: asJson(draft),
    reason: `Sleeper FA/waiver txn ${args.txnId}`,
  });
}

async function moveContract(args: {
  playerId: string;
  fromTeamId: string | null;
  toTeamId: string;
  txnId: string;
  ctx: SyncContext;
}): Promise<boolean> {
  const admin = createAdminClient();
  const contract =
    (args.fromTeamId
      ? await findActiveContract(args.playerId, args.fromTeamId)
      : null) ?? (await findActiveContract(args.playerId));

  if (!contract) return false;

  const moved = moveContractToTeam(
    {
      id: contract.id,
      teamId: contract.team_id,
      playerId: contract.player_id,
      salaryCents: contract.salary_cents,
      firstSeason: contract.first_season,
      lastSeason: contract.last_season,
      acquisitionType: contract.acquisition_type,
      status: contract.status,
      onIr: contract.on_ir,
      sourceTransactionId: contract.source_transaction_id,
    },
    args.toTeamId,
  );

  const { error } = await admin
    .from("contracts")
    .update({ team_id: moved.teamId })
    .eq("id", contract.id);
  if (error) throw new Error(error.message);

  await admin.from("audit_log").insert({
    actor_label: args.ctx.actorLabel,
    action: "contract_traded",
    entity_type: "contract",
    entity_id: contract.id,
    before_value: { team_id: contract.team_id },
    after_value: { team_id: moved.teamId },
    reason: `Sleeper trade txn ${args.txnId}`,
  });
  return true;
}

async function queueCommissionerReview(args: {
  txn: SleeperTransaction;
  ctx: SyncContext;
}) {
  const admin = createAdminClient();
  const { error } = await admin.from("discrepancies").insert({
    status: "open",
    kind: "commissioner_transaction",
    suggested_fix:
      "Review this commissioner Sleeper transaction; contracts were applied automatically.",
    details: {
      sleeper_transaction_id: args.txn.transaction_id,
      type: args.txn.type,
      adds: args.txn.adds,
      drops: args.txn.drops,
      waiver_budget: args.txn.waiver_budget,
    },
  });
  if (error) throw new Error(error.message);
}

async function applyTransaction(args: {
  txn: SleeperTransaction;
  ctx: SyncContext;
  rosterToTeam: Map<number, string>;
  counts: SyncCounts;
}): Promise<void> {
  const { txn, ctx, rosterToTeam, counts } = args;
  const bidCents = sleeperBidDollarsToCents(txn.settings?.waiver_bid ?? null);

  const playerIds = [
    ...Object.keys(txn.adds ?? {}),
    ...Object.keys(txn.drops ?? {}),
  ];
  await ensurePlayersExist(playerIds);

  if (txn.type === "trade") {
    // Trades move contracts; never release/re-create (brief §5.7).
    for (const [playerId, toRosterId] of Object.entries(txn.adds ?? {})) {
      const toTeamId = rosterToTeam.get(toRosterId);
      if (!toTeamId) continue;

      let fromTeamId: string | null = null;
      for (const [droppedId, fromRoster] of Object.entries(txn.drops ?? {})) {
        if (droppedId === playerId) {
          fromTeamId = rosterToTeam.get(fromRoster) ?? null;
          break;
        }
      }

      const moved = await moveContract({
        playerId,
        fromTeamId,
        toTeamId,
        txnId: txn.transaction_id,
        ctx,
      });
      if (moved) {
        counts.contractsMoved = (counts.contractsMoved ?? 0) + 1;
      }
    }
  } else {
    // FA / waiver / commissioner: drops release (dead cap rules), adds create.
    for (const [playerId, rosterId] of Object.entries(txn.drops ?? {})) {
      const teamId = rosterToTeam.get(rosterId);
      if (!teamId) continue;
      const contract = await findActiveContract(playerId, teamId);
      if (!contract) continue;
      await releaseContract({
        contract,
        ctx,
        sourceTransactionId: txn.transaction_id,
      });
      counts.contractsReleased = (counts.contractsReleased ?? 0) + 1;
    }

    for (const [playerId, rosterId] of Object.entries(txn.adds ?? {})) {
      const teamId = rosterToTeam.get(rosterId);
      if (!teamId) continue;

      await createFaContract({
        playerId,
        teamId,
        bidCents:
          txn.type === "waiver" || txn.settings?.waiver_bid != null
            ? bidCents
            : (bidCents ?? 0),
        txnId: txn.transaction_id,
        ctx,
      });
      counts.contractsCreated = (counts.contractsCreated ?? 0) + 1;
    }
  }

  // Traded picks inside the transaction — current owner update happens in picks sync;
  // still note FAAB moves for commissioner awareness.
  if (
    (txn.waiver_budget && txn.waiver_budget.length > 0) ||
    txn.type === "commissioner"
  ) {
    if (txn.type === "commissioner") {
      await queueCommissionerReview({ txn, ctx });
    } else if (txn.waiver_budget && txn.waiver_budget.length > 0) {
      const admin = createAdminClient();
      await admin.from("discrepancies").insert({
        status: "open",
        kind: "trade_faab_review",
        suggested_fix:
          "Review FAAB ($ waiver_budget) moved in this Sleeper trade.",
        details: {
          sleeper_transaction_id: txn.transaction_id,
          waiver_budget: txn.waiver_budget,
        },
      });
    }
  }
}

export async function processSleeperTransactions(args: {
  transactions: SleeperTransaction[];
  ctx: SyncContext;
  rosterToTeam: Map<number, string>;
}): Promise<SyncCounts> {
  const admin = createAdminClient();
  const counts: SyncCounts = {
    transactionsSeen: 0,
    transactionsApplied: 0,
    transactionsIgnored: 0,
  };

  const complete = sortTransactions(
    args.transactions.filter((t) => t.status === "complete"),
  );
  counts.transactionsSeen = complete.length;

  const { data: processedRows, error } = await admin
    .from("transactions_processed")
    .select("sleeper_transaction_id");
  if (error) throw new Error(error.message);

  const processedIds = new Set(
    (processedRows ?? []).map((r) => r.sleeper_transaction_id),
  );

  for (const txn of complete) {
    const occurredAt = msToIso(txn.status_updated ?? txn.created);
    const gate = shouldProcessTransaction({
      sleeperTransactionId: txn.transaction_id,
      occurredAt,
      processedIds,
      baselineTimestamp: args.ctx.baselineTimestamp,
    });

    // No baseline yet: record as ignored so import can set baseline safely.
    if (!args.ctx.baselineTimestamp) {
      if (!processedIds.has(txn.transaction_id)) {
        await markProcessed({
          sleeperTransactionId: txn.transaction_id,
          leagueId: args.ctx.leagueId,
          type: txn.type,
          status: txn.status,
          occurredAt,
          payload: txn,
          ignoredReason: "awaiting_baseline",
        });
        processedIds.add(txn.transaction_id);
        counts.transactionsIgnored = (counts.transactionsIgnored ?? 0) + 1;
      }
      continue;
    }

    if (!gate.shouldProcess) {
      if (
        gate.reason === "before_baseline" ||
        gate.reason === "missing_timestamp_with_baseline"
      ) {
        if (!processedIds.has(txn.transaction_id)) {
          await markProcessed({
            sleeperTransactionId: txn.transaction_id,
            leagueId: args.ctx.leagueId,
            type: txn.type,
            status: txn.status,
            occurredAt,
            payload: txn,
            ignoredReason: gate.reason,
          });
          processedIds.add(txn.transaction_id);
          counts.transactionsIgnored = (counts.transactionsIgnored ?? 0) + 1;
        }
      }
      continue;
    }

    await applyTransaction({
      txn,
      ctx: args.ctx,
      rosterToTeam: args.rosterToTeam,
      counts,
    });

    await markProcessed({
      sleeperTransactionId: txn.transaction_id,
      leagueId: args.ctx.leagueId,
      type: txn.type,
      status: txn.status,
      occurredAt,
      payload: txn,
    });
    processedIds.add(txn.transaction_id);
    counts.transactionsApplied = (counts.transactionsApplied ?? 0) + 1;
  }

  return counts;
}
