import { clampMinCents } from "./money";
import type {
  AcquisitionType,
  CapSettings,
  ContractInput,
  LeaguePhase,
  RookieScaleSlot,
} from "./types";
import { LEAGUE_DEFAULTS } from "./types";

export type ContractSeasonWindow = {
  firstSeason: number;
  lastSeason: number;
};

/**
 * Year 1 of a new contract:
 * - IN_SEASON → the current season year
 * - OFFSEASON → the upcoming season year (caller passes that year as `seasonYear`)
 */
export function contractSeasonWindow(
  seasonYear: number,
  contractLengthSeasons: number = LEAGUE_DEFAULTS.contractLengthSeasons,
): ContractSeasonWindow {
  return {
    firstSeason: seasonYear,
    lastSeason: seasonYear + contractLengthSeasons - 1,
  };
}

/** Resolve which season year becomes Year 1 given league phase. */
export function yearOneForAcquisition(args: {
  phase: LeaguePhase;
  currentSeason: number;
  upcomingSeason: number;
}): number {
  return args.phase === "IN_SEASON"
    ? args.currentSeason
    : args.upcomingSeason;
}

/** Winning FAAB bid → salary. $0 / missing bid becomes minimum ($1). */
export function freeAgentSalaryCents(
  bidCents: number | null | undefined,
  minimumSalaryCents: number = LEAGUE_DEFAULTS.minimumSalaryCents,
): number {
  if (bidCents == null || bidCents <= 0) {
    return minimumSalaryCents;
  }
  return clampMinCents(bidCents, minimumSalaryCents);
}

export function createFreeAgentContract(args: {
  id: string;
  teamId: string;
  playerId: string;
  bidCents: number | null | undefined;
  phase: LeaguePhase;
  currentSeason: number;
  upcomingSeason: number;
  sourceTransactionId?: string | null;
  settings?: CapSettings;
}): ContractInput {
  const settings = args.settings ?? LEAGUE_DEFAULTS;
  const yearOne = yearOneForAcquisition({
    phase: args.phase,
    currentSeason: args.currentSeason,
    upcomingSeason: args.upcomingSeason,
  });
  const window = contractSeasonWindow(
    yearOne,
    settings.contractLengthSeasons,
  );

  return {
    id: args.id,
    teamId: args.teamId,
    playerId: args.playerId,
    salaryCents: freeAgentSalaryCents(args.bidCents, settings.minimumSalaryCents),
    firstSeason: window.firstSeason,
    lastSeason: window.lastSeason,
    acquisitionType: "free_agent",
    status: "active",
    sourceTransactionId: args.sourceTransactionId ?? null,
  };
}

/**
 * Rookie scale lookup.
 * Rounds 1–2: exact (round, pickInRound). Rounds 3–5: flat per round (pickInRound null).
 */
export function rookieSalaryCents(
  scale: readonly RookieScaleSlot[],
  round: number,
  pickInRound: number,
): number | null {
  if (round <= 2) {
    const slot = scale.find(
      (s) => s.round === round && s.pickInRound === pickInRound,
    );
    return slot?.salaryCents ?? null;
  }
  const slot = scale.find((s) => s.round === round && s.pickInRound == null);
  return slot?.salaryCents ?? null;
}

/** pick_in_round = ((pick_no - 1) % teamCount) + 1 */
export function pickInRoundFromPickNo(
  pickNo: number,
  teamCount: number = 12,
): number {
  return ((pickNo - 1) % teamCount) + 1;
}

export function createRookieContract(args: {
  id: string;
  teamId: string;
  playerId: string;
  round: number;
  pickInRound: number;
  scale: readonly RookieScaleSlot[];
  /** Rookie draft is always offseason → Year 1 = upcoming season. */
  upcomingSeason: number;
  sourceTransactionId?: string | null;
  settings?: CapSettings;
}): ContractInput {
  const settings = args.settings ?? LEAGUE_DEFAULTS;
  const salary = rookieSalaryCents(args.scale, args.round, args.pickInRound);
  if (salary == null) {
    throw new Error(
      `Rookie scale not set for round ${args.round} pick ${args.pickInRound}`,
    );
  }
  const window = contractSeasonWindow(
    args.upcomingSeason,
    settings.contractLengthSeasons,
  );

  return {
    id: args.id,
    teamId: args.teamId,
    playerId: args.playerId,
    salaryCents: salary,
    firstSeason: window.firstSeason,
    lastSeason: window.lastSeason,
    acquisitionType: "rookie_draft",
    status: "active",
    sourceTransactionId: args.sourceTransactionId ?? null,
  };
}

export function contractYearOf(
  contract: Pick<ContractInput, "firstSeason" | "lastSeason">,
  season: number,
): number | null {
  if (season < contract.firstSeason || season > contract.lastSeason) {
    return null;
  }
  return season - contract.firstSeason + 1;
}

export function contractCoversSeason(
  contract: Pick<ContractInput, "firstSeason" | "lastSeason" | "status">,
  season: number,
): boolean {
  if (contract.status !== "active" && contract.status !== "pending_expiring") {
    return false;
  }
  return season >= contract.firstSeason && season <= contract.lastSeason;
}

export function moveContractToTeam(
  contract: ContractInput,
  toTeamId: string,
): ContractInput {
  return {
    ...contract,
    teamId: toTeamId,
  };
}

export function withAcquisitionType(
  contract: ContractInput,
  acquisitionType: AcquisitionType,
): ContractInput {
  return { ...contract, acquisitionType };
}
