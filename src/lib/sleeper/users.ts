import { getSleeperLeagueId } from "@/lib/env";
import { fetchLeagueUsers, fetchUserByUsername } from "@/lib/sleeper/api";
import type { SleeperUser } from "@/lib/sleeper/types";

export type ResolvedLeagueOwner = {
  sleeperOwnerId: string;
  sleeperUsername: string;
  teamName: string;
  avatar: string | null;
};

function normalizeUsername(value: string) {
  return value.trim().replace(/^@/, "").toLowerCase();
}

export async function lookupSleeperUserByUsername(username: string) {
  const normalized = normalizeUsername(username);
  if (!normalized) return null;
  return fetchUserByUsername(normalized);
}

/**
 * Resolve a Sleeper username to a league owner.
 * Prefers live Sleeper league membership when SLEEPER_LEAGUE_ID is set.
 */
export async function resolveLeagueOwnerByUsername(username: string): Promise<
  | {
      ok: true;
      owner: ResolvedLeagueOwner;
      source: "sleeper" | "pending-local";
    }
  | { ok: false; error: string }
> {
  const normalized = normalizeUsername(username);
  if (!normalized) {
    return { ok: false, error: "Enter a Sleeper username." };
  }

  const leagueId = getSleeperLeagueId();

  if (!leagueId) {
    // Phase 2 local path: username must match a seeded/imported team row later.
    return {
      ok: true,
      source: "pending-local",
      owner: {
        sleeperOwnerId: `local:${normalized}`,
        sleeperUsername: normalized,
        teamName: normalized,
        avatar: null,
      },
    };
  }

  const sleeperUser = await lookupSleeperUserByUsername(normalized);
  if (!sleeperUser?.user_id) {
    return {
      ok: false,
      error: `No Sleeper user found for “${normalized}”. Check the spelling.`,
    };
  }

  const leagueUsers = await fetchLeagueUsers(leagueId);
  if (!leagueUsers) {
    return {
      ok: false,
      error: "Could not load the Sleeper league. Check SLEEPER_LEAGUE_ID.",
    };
  }

  const match = leagueUsers.find(
    (user) => user.user_id === sleeperUser.user_id,
  );
  if (!match) {
    return {
      ok: false,
      error: `“${normalized}” is not in this Sleeper league.`,
    };
  }

  const teamName =
    match.metadata?.team_name?.trim() ||
    match.display_name?.trim() ||
    match.username?.trim() ||
    normalized;

  return {
    ok: true,
    source: "sleeper",
    owner: {
      sleeperOwnerId: match.user_id,
      sleeperUsername: normalizeUsername(
        match.username || match.display_name || normalized,
      ),
      teamName,
      avatar: match.avatar ?? null,
    },
  };
}

export type { SleeperUser };
export { normalizeUsername };
