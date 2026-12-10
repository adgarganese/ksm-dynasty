/** Integer-cent helpers. Never use floating-point dollars in the rules engine. */

export function dollarsToCents(dollars: number): number {
  return Math.round(dollars * 100);
}

export function centsToDollars(cents: number): number {
  return cents / 100;
}

/** Half of salary in cents, keeping half-dollar precision (e.g. 50% of $15 = $7.50). */
export function halfOfCents(cents: number): number {
  return Math.round(cents / 2);
}

export function clampMinCents(cents: number, minimumCents: number): number {
  return Math.max(cents, minimumCents);
}
