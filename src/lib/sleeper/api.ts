import { sleeperFetch } from "@/lib/sleeper/client";
import type {
  SleeperDraft,
  SleeperDraftPick,
  SleeperLeague,
  SleeperNflState,
  SleeperPlayer,
  SleeperRoster,
  SleeperTradedPick,
  SleeperTransaction,
  SleeperUser,
} from "@/lib/sleeper/types";

export async function fetchNflState() {
  const state = await sleeperFetch<SleeperNflState>("/state/nfl", {
    allow404: false,
  });
  if (!state) throw new Error("Sleeper NFL state returned empty.");
  return state;
}

export async function fetchLeague(leagueId: string) {
  return sleeperFetch<SleeperLeague>(
    `/league/${encodeURIComponent(leagueId)}`,
  );
}

export async function fetchLeagueUsers(leagueId: string) {
  return sleeperFetch<SleeperUser[]>(
    `/league/${encodeURIComponent(leagueId)}/users`,
  );
}

export async function fetchLeagueRosters(leagueId: string) {
  return sleeperFetch<SleeperRoster[]>(
    `/league/${encodeURIComponent(leagueId)}/rosters`,
  );
}

export async function fetchLeagueTransactions(leagueId: string, round: number) {
  return (
    (await sleeperFetch<SleeperTransaction[]>(
      `/league/${encodeURIComponent(leagueId)}/transactions/${round}`,
    )) ?? []
  );
}

/** Fetch transaction legs for weeks 0..maxRound (includes offseason legs). */
export async function fetchAllLeagueTransactions(
  leagueId: string,
  maxRound: number,
) {
  const rounds = Array.from(
    { length: Math.max(0, maxRound) + 1 },
    (_, i) => i,
  );
  const batches = await Promise.all(
    rounds.map((round) => fetchLeagueTransactions(leagueId, round)),
  );

  const byId = new Map<string, SleeperTransaction>();
  for (const batch of batches) {
    for (const txn of batch) {
      byId.set(txn.transaction_id, txn);
    }
  }
  return [...byId.values()];
}

export async function fetchTradedPicks(leagueId: string) {
  return (
    (await sleeperFetch<SleeperTradedPick[]>(
      `/league/${encodeURIComponent(leagueId)}/traded_picks`,
    )) ?? []
  );
}

export async function fetchLeagueDrafts(leagueId: string) {
  return (
    (await sleeperFetch<SleeperDraft[]>(
      `/league/${encodeURIComponent(leagueId)}/drafts`,
    )) ?? []
  );
}

export async function fetchDraftPicks(draftId: string) {
  return (
    (await sleeperFetch<SleeperDraftPick[]>(
      `/draft/${encodeURIComponent(draftId)}/picks`,
    )) ?? []
  );
}

export async function fetchNflPlayers(filters?: {
  position?: string;
  active?: boolean;
}) {
  const params = new URLSearchParams();
  if (filters?.position) params.set("position", filters.position);
  if (filters?.active != null) params.set("active", String(filters.active));
  const qs = params.toString();
  const path = qs ? `/players/nfl?${qs}` : "/players/nfl";
  return (
    (await sleeperFetch<Record<string, SleeperPlayer>>(path, {
      allow404: false,
    })) ?? {}
  );
}

export async function fetchUserByUsername(username: string) {
  return sleeperFetch<SleeperUser>(`/user/${encodeURIComponent(username)}`);
}

/** User's NFL leagues for a season (used to find dynasty rollover IDs). */
export async function fetchUserLeaguesNfl(userId: string, season: number) {
  return (
    (await sleeperFetch<SleeperLeague[]>(
      `/user/${encodeURIComponent(userId)}/leagues/nfl/${season}`,
    )) ?? []
  );
}
