import { teamCapSnapshot } from "./cap";
import { moveContractToTeam } from "./contracts";
import type {
  CapSettings,
  ContractInput,
  DeadCapEntry,
  TeamCapSnapshot,
  TradeAssetMove,
} from "./types";

/**
 * Apply trade moves: each contract moves unchanged (salary, years, acquisition type).
 * Multi-team trades supported (2–12).
 */
export function applyTradeMoves(
  contracts: readonly ContractInput[],
  moves: readonly TradeAssetMove[],
): ContractInput[] {
  const map = new Map(contracts.map((c) => [c.id, { ...c }]));

  for (const move of moves) {
    const existing = map.get(move.contractId);
    if (!existing) {
      throw new Error(`Unknown contract in trade: ${move.contractId}`);
    }
    if (existing.teamId !== move.fromTeamId) {
      throw new Error(
        `Contract ${move.contractId} is not on team ${move.fromTeamId}`,
      );
    }
    map.set(move.contractId, moveContractToTeam(existing, move.toTeamId));
  }

  return Array.from(map.values());
}

export type TradeCapProjection = {
  teamId: string;
  before: TeamCapSnapshot[];
  after: TeamCapSnapshot[];
};

export function projectTradeCaps(args: {
  teamIds: readonly string[];
  contracts: readonly ContractInput[];
  deadCap: readonly DeadCapEntry[];
  moves: readonly TradeAssetMove[];
  currentSeason: number;
  settings?: CapSettings;
}): TradeCapProjection[] {
  const afterContracts = applyTradeMoves(args.contracts, args.moves);
  const seasons = [0, 1, 2].map((o) => args.currentSeason + o);

  return args.teamIds.map((teamId) => ({
    teamId,
    before: seasons.map((season) =>
      teamCapSnapshot({
        teamId,
        season,
        contracts: args.contracts,
        deadCap: args.deadCap,
        settings: args.settings,
      }),
    ),
    after: seasons.map((season) =>
      teamCapSnapshot({
        teamId,
        season,
        contracts: afterContracts,
        deadCap: args.deadCap,
        settings: args.settings,
      }),
    ),
  }));
}
