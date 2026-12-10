/**
 * Sync idempotency + baseline helpers (pure).
 * Actual persistence of processed IDs is Phase 4; these decide whether to apply.
 */

export type TransactionGateInput = {
  sleeperTransactionId: string;
  occurredAt: Date | string | null;
  processedIds: ReadonlySet<string>;
  baselineTimestamp: Date | string | null;
};

export type TransactionGateResult = {
  shouldProcess: boolean;
  reason:
    | "ok"
    | "already_processed"
    | "before_baseline"
    | "missing_timestamp_with_baseline";
};

function toTime(value: Date | string | null | undefined): number | null {
  if (value == null) return null;
  const t = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return Number.isFinite(t) ? t : null;
}

export function shouldProcessTransaction(
  input: TransactionGateInput,
): TransactionGateResult {
  if (input.processedIds.has(input.sleeperTransactionId)) {
    return { shouldProcess: false, reason: "already_processed" };
  }

  const baseline = toTime(input.baselineTimestamp);
  if (baseline != null) {
    const occurred = toTime(input.occurredAt);
    if (occurred == null) {
      return {
        shouldProcess: false,
        reason: "missing_timestamp_with_baseline",
      };
    }
    if (occurred < baseline) {
      return { shouldProcess: false, reason: "before_baseline" };
    }
  }

  return { shouldProcess: true, reason: "ok" };
}

/**
 * In-memory idempotent contract factory for tests / dry runs.
 * Returns null when the transaction should not create another contract.
 */
export function createContractOnce<T>(args: {
  sleeperTransactionId: string;
  occurredAt: Date | string | null;
  processedIds: Set<string>;
  baselineTimestamp: Date | string | null;
  create: () => T;
}): { created: T | null; gate: TransactionGateResult } {
  const gate = shouldProcessTransaction({
    sleeperTransactionId: args.sleeperTransactionId,
    occurredAt: args.occurredAt,
    processedIds: args.processedIds,
    baselineTimestamp: args.baselineTimestamp,
  });

  if (!gate.shouldProcess) {
    return { created: null, gate };
  }

  const created = args.create();
  args.processedIds.add(args.sleeperTransactionId);
  return { created, gate };
}
