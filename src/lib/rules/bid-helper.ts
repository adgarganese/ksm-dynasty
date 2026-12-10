import type { CapSettings } from "./types";
import { LEAGUE_DEFAULTS } from "./types";

export type BidHelperResult = {
  /** Max FAAB bid in cents. 0 means the team cannot bid (no room for minimum). */
  maxBidCents: number;
  canBid: boolean;
  /** True when a winning bid at this amount would create dead-cap exposure if cut in-season. */
  deadCapWarningAtMax: boolean;
  hasOpenRosterSpot: boolean;
  capSpaceAfterMaxBidCents: number;
};

/**
 * FAAB is empty cap space only — no separate FAAB budget.
 * Never suggest less than $1 when bidding is possible; never more than cap space.
 */
export function freeAgentBidHelper(args: {
  capSpaceCents: number;
  openRosterSpots: number;
  settings?: CapSettings;
}): BidHelperResult {
  const settings = args.settings ?? LEAGUE_DEFAULTS;
  const min = settings.minimumSalaryCents;
  const space = args.capSpaceCents;
  const hasOpenRosterSpot = args.openRosterSpots > 0;

  if (space < min || !hasOpenRosterSpot) {
    return {
      maxBidCents: 0,
      canBid: false,
      deadCapWarningAtMax: false,
      hasOpenRosterSpot,
      capSpaceAfterMaxBidCents: space,
    };
  }

  // Max bid = full empty cap space (FAAB = cap space)
  const maxBidCents = space;
  const deadCapWarningAtMax = maxBidCents >= settings.deadCapThresholdCents;

  return {
    maxBidCents,
    canBid: true,
    deadCapWarningAtMax,
    hasOpenRosterSpot,
    capSpaceAfterMaxBidCents: 0,
  };
}

/** Cap after a hypothetical winning bid (salary = bid, min $1). */
export function capAfterPickupCents(args: {
  capSpaceCents: number;
  bidCents: number;
  settings?: CapSettings;
}): number {
  const settings = args.settings ?? LEAGUE_DEFAULTS;
  const salary = Math.max(args.bidCents, settings.minimumSalaryCents);
  return args.capSpaceCents - salary;
}
