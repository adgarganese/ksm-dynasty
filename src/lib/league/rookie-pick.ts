import { rookieSalaryCents } from "@/lib/rules";
import type { RookieScaleSlot } from "@/lib/rules";
import { formatDollarsFromCents } from "@/lib/format";

export type RookiePickSalaryDisplay = {
  kind: "exact" | "range" | "unset";
  label: string;
  cents: number | null;
  minCents: number | null;
  maxCents: number | null;
};

/**
 * Exact salary when pick_in_round is known (or flat rounds 3–5).
 * Otherwise show the min–max range for that round from the scale.
 */
export function draftPickSalaryDisplay(args: {
  round: number;
  pickInRound: number | null;
  scale: readonly RookieScaleSlot[];
}): RookiePickSalaryDisplay {
  const { round, pickInRound, scale } = args;

  if (round >= 3) {
    const flat = rookieSalaryCents(scale, round, 1);
    if (flat == null) {
      return {
        kind: "unset",
        label: "Scale not set",
        cents: null,
        minCents: null,
        maxCents: null,
      };
    }
    return {
      kind: "exact",
      label: formatDollarsFromCents(flat),
      cents: flat,
      minCents: flat,
      maxCents: flat,
    };
  }

  if (pickInRound != null) {
    const exact = rookieSalaryCents(scale, round, pickInRound);
    if (exact == null) {
      return {
        kind: "unset",
        label: "Scale not set",
        cents: null,
        minCents: null,
        maxCents: null,
      };
    }
    return {
      kind: "exact",
      label: formatDollarsFromCents(exact),
      cents: exact,
      minCents: exact,
      maxCents: exact,
    };
  }

  const slots = scale.filter(
    (s) => s.round === round && s.pickInRound != null && s.salaryCents != null,
  );
  if (!slots.length) {
    return {
      kind: "unset",
      label: "Scale not set",
      cents: null,
      minCents: null,
      maxCents: null,
    };
  }
  const values = slots.map((s) => s.salaryCents as number);
  const minCents = Math.min(...values);
  const maxCents = Math.max(...values);
  if (minCents === maxCents) {
    return {
      kind: "exact",
      label: formatDollarsFromCents(minCents),
      cents: minCents,
      minCents,
      maxCents,
    };
  }
  return {
    kind: "range",
    label: `${formatDollarsFromCents(minCents)}–${formatDollarsFromCents(maxCents)}`,
    cents: null,
    minCents,
    maxCents,
  };
}

/** Projected rookie salary cents for outlook (0 when unset / range unknown → use mid or 0). */
export function projectedRookieSalaryCents(args: {
  round: number;
  pickInRound: number | null;
  scale: readonly RookieScaleSlot[];
}): number {
  const display = draftPickSalaryDisplay(args);
  if (display.cents != null) return display.cents;
  if (display.minCents != null && display.maxCents != null) {
    return Math.round((display.minCents + display.maxCents) / 2);
  }
  return 0;
}
