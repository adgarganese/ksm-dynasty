/**
 * Display helpers for money stored as integer cents.
 */
export function formatDollarsFromCents(cents: number): string {
  const dollars = cents / 100;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: dollars % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(dollars);
}

/** Signed money for cap space (e.g. -$12). */
export function formatSignedDollarsFromCents(cents: number): string {
  const formatted = formatDollarsFromCents(Math.abs(cents));
  if (cents < 0) return `-${formatted}`;
  if (cents > 0) return formatted;
  return formatDollarsFromCents(0);
}

export function formatLeagueDateTime(
  iso: string | null | undefined,
  timeZone = "America/New_York",
): string {
  if (!iso) return "—";
  return `${new Date(iso).toLocaleString("en-US", {
    timeZone,
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })} ET`;
}

export function formatLeagueDate(
  iso: string | null | undefined,
  timeZone = "America/New_York",
): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-US", {
    timeZone,
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
