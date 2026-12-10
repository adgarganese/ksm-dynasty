import { contractCoversSeason } from "./contracts";
import type {
  CapSettings,
  ContractInput,
  DeadCapEntry,
  TeamCapSnapshot,
} from "./types";
import { LEAGUE_DEFAULTS } from "./types";

export function salariesForSeason(
  contracts: readonly ContractInput[],
  teamId: string,
  season: number,
): number {
  return contracts
    .filter(
      (c) =>
        c.teamId === teamId &&
        contractCoversSeason(c, season) &&
        (c.status === "active" || c.status === "pending_expiring"),
    )
    .reduce((sum, c) => sum + c.salaryCents, 0);
}

export function deadCapForSeason(
  deadCap: readonly DeadCapEntry[],
  teamId: string,
  season: number,
): number {
  return deadCap
    .filter((d) => d.teamId === teamId && d.season === season)
    .reduce((sum, d) => sum + d.amountCents, 0);
}

/** cap_used(S) = salaries covering S + dead cap for S (active + IR both count). */
export function capUsedCents(args: {
  contracts: readonly ContractInput[];
  deadCap: readonly DeadCapEntry[];
  teamId: string;
  season: number;
}): number {
  return (
    salariesForSeason(args.contracts, args.teamId, args.season) +
    deadCapForSeason(args.deadCap, args.teamId, args.season)
  );
}

export function capSpaceCents(
  usedCents: number,
  salaryCapCents: number = LEAGUE_DEFAULTS.salaryCapCents,
): number {
  return salaryCapCents - usedCents;
}

export function isOverCap(
  usedCents: number,
  salaryCapCents: number = LEAGUE_DEFAULTS.salaryCapCents,
): boolean {
  return usedCents > salaryCapCents;
}

export function rosterCounts(
  contracts: readonly ContractInput[],
  teamId: string,
  season: number,
): { activeCount: number; irCount: number } {
  const activeContracts = contracts.filter(
    (c) =>
      c.teamId === teamId &&
      c.status === "active" &&
      contractCoversSeason(c, season),
  );
  const irCount = activeContracts.filter((c) => c.onIr).length;
  const activeCount = activeContracts.length - irCount;
  return { activeCount, irCount };
}

export function teamCapSnapshot(args: {
  teamId: string;
  season: number;
  contracts: readonly ContractInput[];
  deadCap: readonly DeadCapEntry[];
  settings?: CapSettings;
}): TeamCapSnapshot {
  const settings = args.settings ?? LEAGUE_DEFAULTS;
  const salaryCents = salariesForSeason(
    args.contracts,
    args.teamId,
    args.season,
  );
  const deadCapCents = deadCapForSeason(
    args.deadCap,
    args.teamId,
    args.season,
  );
  const used = salaryCents + deadCapCents;
  const { activeCount, irCount } = rosterCounts(
    args.contracts,
    args.teamId,
    args.season,
  );

  return {
    teamId: args.teamId,
    season: args.season,
    salaryCents,
    deadCapCents,
    capUsedCents: used,
    capSpaceCents: capSpaceCents(used, settings.salaryCapCents),
    overCap: isOverCap(used, settings.salaryCapCents),
    activeCount,
    irCount,
    overRoster: activeCount > settings.maxActiveRoster,
    overIr: irCount > settings.maxIr,
  };
}

/** Outlook for current season + next two (committed money). */
export function threeYearOutlook(args: {
  teamId: string;
  currentSeason: number;
  contracts: readonly ContractInput[];
  deadCap: readonly DeadCapEntry[];
  settings?: CapSettings;
}): TeamCapSnapshot[] {
  return [0, 1, 2].map((offset) =>
    teamCapSnapshot({
      ...args,
      season: args.currentSeason + offset,
    }),
  );
}
