import { halfOfCents } from "./money";
import type {
  AcquisitionType,
  CapSettings,
  DeadCapEntry,
  LeaguePhase,
} from "./types";
import { LEAGUE_DEFAULTS } from "./types";

export type DeadCapCalculation = {
  applies: boolean;
  amountCents: number;
  reason: string | null;
};

/**
 * Dead cap when a player is cut (brief §5.6):
 * - Only IN_SEASON
 * - Only listed acquisition types (default: free_agent)
 * - Only salary ≥ threshold ($10)
 * - Amount = 50% of that season's salary, current season only
 */
export function calculateDeadCapOnRelease(args: {
  phase: LeaguePhase;
  acquisitionType: AcquisitionType;
  salaryCents: number;
  settings?: CapSettings;
}): DeadCapCalculation {
  const settings = args.settings ?? LEAGUE_DEFAULTS;

  if (args.phase !== "IN_SEASON") {
    return {
      applies: false,
      amountCents: 0,
      reason: "Offseason cuts carry no dead-cap penalty",
    };
  }

  if (!settings.deadCapAcquisitionTypes.includes(args.acquisitionType)) {
    return {
      applies: false,
      amountCents: 0,
      reason: `Acquisition type ${args.acquisitionType} is not subject to dead cap`,
    };
  }

  if (args.salaryCents < settings.deadCapThresholdCents) {
    return {
      applies: false,
      amountCents: 0,
      reason: `Salary below dead-cap threshold (${settings.deadCapThresholdCents} cents)`,
    };
  }

  const amountCents =
    settings.deadCapPercentage === 50
      ? halfOfCents(args.salaryCents)
      : Math.round((args.salaryCents * settings.deadCapPercentage) / 100);

  return {
    applies: true,
    amountCents,
    reason: `${settings.deadCapPercentage}% dead cap on in-season free-agent release`,
  };
}

export function buildDeadCapEntry(args: {
  teamId: string;
  season: number;
  amountCents: number;
  playerId?: string | null;
  contractId?: string | null;
  reason?: string | null;
}): DeadCapEntry {
  return {
    teamId: args.teamId,
    season: args.season,
    amountCents: args.amountCents,
    playerId: args.playerId ?? null,
    contractId: args.contractId ?? null,
    reason: args.reason ?? null,
  };
}
