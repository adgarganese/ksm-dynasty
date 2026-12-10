import type { ContractInput, DeadCapEntry } from "@/lib/rules";
import type { Contract, DeadCap } from "@/lib/supabase/types";

export function contractToInput(row: Contract): ContractInput {
  return {
    id: row.id,
    teamId: row.team_id,
    playerId: row.player_id,
    salaryCents: row.salary_cents,
    firstSeason: row.first_season,
    lastSeason: row.last_season,
    acquisitionType: row.acquisition_type,
    status: row.status,
    onIr: row.on_ir,
    sourceTransactionId: row.source_transaction_id,
  };
}

export function deadCapToEntry(row: DeadCap): DeadCapEntry {
  return {
    id: row.id,
    teamId: row.team_id,
    season: row.season,
    amountCents: row.amount_cents,
    playerId: row.player_id,
    contractId: row.contract_id,
    reason: row.reason,
  };
}
