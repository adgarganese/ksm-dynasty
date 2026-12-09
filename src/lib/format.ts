/**
 * Display helpers for money stored as integer cents.
 * Phase 1 stub — rules engine will own the real math later.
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
