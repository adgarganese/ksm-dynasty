const SUFFIX_RE =
  /\b(jr|sr|ii|iii|iv|v)\b\.?/gi;
const NON_ALNUM_RE = /[^a-z0-9]/g;

/** Normalize player names for matching (AAV / import / search). */
export function normalizePlayerSearchName(name: string): string {
  return name
    .toLowerCase()
    .replace(SUFFIX_RE, " ")
    .replace(NON_ALNUM_RE, "")
    .trim();
}

export function sleeperFullName(player: {
  full_name?: string | null;
  first_name?: string | null;
  last_name?: string | null;
}): string {
  if (player.full_name?.trim()) return player.full_name.trim();
  return [player.first_name, player.last_name]
    .filter(Boolean)
    .join(" ")
    .trim();
}

export function msToIso(ms: number | null | undefined): string | null {
  if (ms == null || !Number.isFinite(ms)) return null;
  return new Date(ms).toISOString();
}

/** Sleeper FAAB / waiver_bid is in whole dollars → integer cents. */
export function sleeperBidDollarsToCents(
  bidDollars: number | null | undefined,
): number | null {
  if (bidDollars == null || !Number.isFinite(bidDollars)) return null;
  return Math.round(bidDollars * 100);
}
