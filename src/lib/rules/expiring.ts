import { clampMinCents } from "./money";
import type { CapSettings, PendingExpiringPlayer } from "./types";
import { LEAGUE_DEFAULTS } from "./types";

/** AAV $0 or missing → minimum salary ($1). */
export function aavResignSalaryCents(
  aavCents: number | null | undefined,
  minimumSalaryCents: number = LEAGUE_DEFAULTS.minimumSalaryCents,
): number {
  if (aavCents == null || aavCents <= 0) {
    return minimumSalaryCents;
  }
  return clampMinCents(aavCents, minimumSalaryCents);
}

export type ExpiringProcessResult = {
  contractId: string;
  playerId: string;
  action: "resign" | "release" | "skip";
  salaryCents: number | null;
  reason: string;
};

function effectiveAav(
  player: PendingExpiringPlayer,
  minimumSalaryCents: number,
): number {
  return aavResignSalaryCents(player.aavCents, minimumSalaryCents);
}

/**
 * Sort pending players for August 15 processing:
 * - Explicit priority (lower first) when any priorities are set for that team
 * - Otherwise highest AAV first
 */
export function sortPendingForDeadline(
  players: readonly PendingExpiringPlayer[],
  minimumSalaryCents: number = LEAGUE_DEFAULTS.minimumSalaryCents,
): PendingExpiringPlayer[] {
  const hasAnyPriority = players.some((p) => p.priority != null);

  return [...players].sort((a, b) => {
    if (hasAnyPriority) {
      const pa = a.priority ?? Number.MAX_SAFE_INTEGER;
      const pb = b.priority ?? Number.MAX_SAFE_INTEGER;
      if (pa !== pb) return pa - pb;
    }
    const aavDiff =
      effectiveAav(b, minimumSalaryCents) - effectiveAav(a, minimumSalaryCents);
    if (aavDiff !== 0) return aavDiff;
    return a.contractId.localeCompare(b.contractId);
  });
}

/**
 * August 15 deadline processing for one team (brief §5.8):
 * - Already "release" → release
 * - Already "resign" → resign if it fits, else release
 * - Still "pending" → auto re-sign if room (in priority / AAV order); else release
 */
export function processAugust15ForTeam(args: {
  pending: readonly PendingExpiringPlayer[];
  availableCapCents: number;
  settings?: CapSettings;
}): ExpiringProcessResult[] {
  const settings = args.settings ?? LEAGUE_DEFAULTS;
  const sorted = sortPendingForDeadline(args.pending, settings.minimumSalaryCents);
  let remaining = args.availableCapCents;
  const results: ExpiringProcessResult[] = [];

  for (const player of sorted) {
    if (player.choice === "release") {
      results.push({
        contractId: player.contractId,
        playerId: player.playerId,
        action: "release",
        salaryCents: null,
        reason: "Owner chose release",
      });
      continue;
    }

    const salary = effectiveAav(player, settings.minimumSalaryCents);
    const wantsResign =
      player.choice === "resign" || player.choice === "pending";

    if (wantsResign && salary <= remaining) {
      remaining -= salary;
      results.push({
        contractId: player.contractId,
        playerId: player.playerId,
        action: "resign",
        salaryCents: salary,
        reason:
          player.choice === "resign"
            ? "Owner chose re-sign; fits under cap"
            : "Auto re-signed; fits under remaining cap",
      });
    } else {
      results.push({
        contractId: player.contractId,
        playerId: player.playerId,
        action: "release",
        salaryCents: null,
        reason:
          player.choice === "resign"
            ? "Owner chose re-sign but not enough cap room"
            : "Pending auto-process: not enough cap room",
      });
    }
  }

  return results;
}
