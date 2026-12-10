/** Cap compliance display status (brief §8 / §9.1). */
export type CapStatusKind = "compliant" | "near" | "over";

/** Amber when under $15 of space (and not over). */
export const NEAR_CAP_THRESHOLD_CENTS = 1_500;

export function capStatusKind(args: {
  overCap: boolean;
  capSpaceCents: number;
  nearThresholdCents?: number;
}): CapStatusKind {
  if (args.overCap || args.capSpaceCents < 0) return "over";
  const near = args.nearThresholdCents ?? NEAR_CAP_THRESHOLD_CENTS;
  if (args.capSpaceCents < near) return "near";
  return "compliant";
}

export function capStatusLabel(kind: CapStatusKind): string {
  switch (kind) {
    case "over":
      return "Over cap";
    case "near":
      return "Near cap";
    default:
      return "Compliant";
  }
}
