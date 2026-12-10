import { clampMinCents } from "./money";
import type {
  CapSettings,
  ContractInput,
  PendingExpiringPlayer,
} from "./types";
import { LEAGUE_DEFAULTS } from "./types";
import { contractCoversSeason, contractSeasonWindow } from "./contracts";
import { capSpaceCents, deadCapForSeason, salariesForSeason } from "./cap";

/** AAV $0 or missing → minimum salary ($1). */
export function aavResignSalaryCents(
  aavCents: number | null | undefined,
  minimumSalaryCents: number = LEAGUE_DEFAULTS.minimumSalaryCents,
): number {
  if (aavCents == null || aavCents <= 0) {
    return minimumSalaryCents;
  }
  return clampMinCents(aavCents, minimumSalaryCents);
}

export type ExpiringProcessResult = {
  contractId: string;
  playerId: string;
  action: "resign" | "release" | "skip";
  salaryCents: number | null;
  reason: string;
};

export type ProjectedCapAfterChoices = {
  teamId: string;
  season: number;
  baseSalaryCents: number;
  deadCapCents: number;
  resignSalaryCents: number;
  projectedUsedCents: number;
  projectedSpaceCents: number;
  overCap: boolean;
  resignCount: number;
  releaseCount: number;
  pendingCount: number;
  aavPendingCount: number;
};

/**
 * Projected upcoming-season cap after owner re-sign / release choices.
 * Pending choices are treated as re-sign (the default / Aug 15 auto path).
 * AAV missing or $0 → minimum salary; still counts toward the projection.
 */
export function projectedCapAfterExpiringChoices(args: {
  teamId: string;
  upcomingSeason: number;
  /** Non-expiring contracts (typically status active covering the upcoming season). */
  contracts: readonly ContractInput[];
  deadCap: readonly { teamId: string; season: number; amountCents: number }[];
  pending: readonly PendingExpiringPlayer[];
  settings?: CapSettings;
}): ProjectedCapAfterChoices {
  const settings = args.settings ?? LEAGUE_DEFAULTS;
  const baseSalaryCents = salariesForSeason(
    args.contracts.filter((c) => c.status === "active"),
    args.teamId,
    args.upcomingSeason,
  );
  const deadCapCents = deadCapForSeason(
    args.deadCap,
    args.teamId,
    args.upcomingSeason,
  );

  let resignSalaryCents = 0;
  let resignCount = 0;
  let releaseCount = 0;
  let pendingCount = 0;
  let aavPendingCount = 0;

  for (const player of args.pending) {
    if (player.teamId !== args.teamId) continue;
    if (player.choice === "release") {
      releaseCount += 1;
      continue;
    }
    if (player.choice === "pending") pendingCount += 1;
    else resignCount += 1;
    if (player.aavCents == null) aavPendingCount += 1;
    resignSalaryCents += aavResignSalaryCents(
      player.aavCents,
      settings.minimumSalaryCents,
    );
  }

  const projectedUsedCents =
    baseSalaryCents + deadCapCents + resignSalaryCents;
  const projectedSpaceCents = capSpaceCents(
    projectedUsedCents,
    settings.salaryCapCents,
  );

  return {
    teamId: args.teamId,
    season: args.upcomingSeason,
    baseSalaryCents,
    deadCapCents,
    resignSalaryCents,
    projectedUsedCents,
    projectedSpaceCents,
    overCap: projectedUsedCents > settings.salaryCapCents,
    resignCount,
    releaseCount,
    pendingCount,
    aavPendingCount,
  };
}

/** Cap room available for August 15 re-signs (excludes pending_expiring salaries). */
export function availableCapForAugust15(args: {
  teamId: string;
  upcomingSeason: number;
  contracts: readonly ContractInput[];
  deadCap: readonly { teamId: string; season: number; amountCents: number }[];
  settings?: CapSettings;
}): number {
  const settings = args.settings ?? LEAGUE_DEFAULTS;
  const used =
    salariesForSeason(
      args.contracts.filter((c) => c.status === "active"),
      args.teamId,
      args.upcomingSeason,
    ) +
    deadCapForSeason(args.deadCap, args.teamId, args.upcomingSeason);
  return settings.salaryCapCents - used;
}

export function createAavResignContract(args: {
  id: string;
  teamId: string;
  playerId: string;
  aavCents: number | null | undefined;
  upcomingSeason: number;
  settings?: CapSettings;
}): ContractInput {
  const settings = args.settings ?? LEAGUE_DEFAULTS;
  const window = contractSeasonWindow(
    args.upcomingSeason,
    settings.contractLengthSeasons,
  );
  return {
    id: args.id,
    teamId: args.teamId,
    playerId: args.playerId,
    salaryCents: aavResignSalaryCents(
      args.aavCents,
      settings.minimumSalaryCents,
    ),
    firstSeason: window.firstSeason,
    lastSeason: window.lastSeason,
    acquisitionType: "aav_resign",
    status: "active",
  };
}

/** Contracts whose final season was the season that just ended. */
export function contractsExpiringAfterSeason(
  contracts: readonly Pick<
    ContractInput,
    "id" | "lastSeason" | "status"
  >[],
  endedSeason: number,
): string[] {
  return contracts
    .filter(
      (c) =>
        c.lastSeason === endedSeason &&
        (c.status === "active" || c.status === "pending_expiring"),
    )
    .map((c) => c.id);
}

export function contractStillCoversUpcoming(
  contract: Pick<ContractInput, "firstSeason" | "lastSeason" | "status">,
  upcomingSeason: number,
): boolean {
  return contractCoversSeason(contract, upcomingSeason);
}

function effectiveAav(
  player: PendingExpiringPlayer,
  minimumSalaryCents: number,
): number {
  return aavResignSalaryCents(player.aavCents, minimumSalaryCents);
}

/**
 * Sort pending players for August 15 processing:
 * - Explicit priority (lower first) when any priorities are set for that team
 * - Otherwise highest AAV first
 */
export function sortPendingForDeadline(
  players: readonly PendingExpiringPlayer[],
  minimumSalaryCents: number = LEAGUE_DEFAULTS.minimumSalaryCents,
): PendingExpiringPlayer[] {
  const hasAnyPriority = players.some((p) => p.priority != null);

  return [...players].sort((a, b) => {
    if (hasAnyPriority) {
      const pa = a.priority ?? Number.MAX_SAFE_INTEGER;
      const pb = b.priority ?? Number.MAX_SAFE_INTEGER;
      if (pa !== pb) return pa - pb;
    }
    const aavDiff =
      effectiveAav(b, minimumSalaryCents) - effectiveAav(a, minimumSalaryCents);
    if (aavDiff !== 0) return aavDiff;
    return a.contractId.localeCompare(b.contractId);
  });
}

/**
 * August 15 deadline processing for one team (brief §5.8):
 * - Already "release" → release
 * - Already "resign" → resign if it fits, else release
 * - Still "pending" → auto re-sign if room (in priority / AAV order); else release
 */
export function processAugust15ForTeam(args: {
  pending: readonly PendingExpiringPlayer[];
  availableCapCents: number;
  settings?: CapSettings;
}): ExpiringProcessResult[] {
  const settings = args.settings ?? LEAGUE_DEFAULTS;
  const sorted = sortPendingForDeadline(args.pending, settings.minimumSalaryCents);
  let remaining = args.availableCapCents;
  const results: ExpiringProcessResult[] = [];

  for (const player of sorted) {
    if (player.choice === "release") {
      results.push({
        contractId: player.contractId,
        playerId: player.playerId,
        action: "release",
        salaryCents: null,
        reason: "Owner chose release",
      });
      continue;
    }

    const salary = effectiveAav(player, settings.minimumSalaryCents);
    const wantsResign =
      player.choice === "resign" || player.choice === "pending";

    if (wantsResign && salary <= remaining) {
      remaining -= salary;
      results.push({
        contractId: player.contractId,
        playerId: player.playerId,
        action: "resign",
        salaryCents: salary,
        reason:
          player.choice === "resign"
            ? "Owner chose re-sign; fits under cap"
            : "Auto re-signed; fits under remaining cap",
      });
    } else {
      results.push({
        contractId: player.contractId,
        playerId: player.playerId,
        action: "release",
        salaryCents: null,
        reason:
          player.choice === "resign"
            ? "Owner chose re-sign but not enough cap room"
            : "Pending auto-process: not enough cap room",
      });
    }
  }

  return results;
}
