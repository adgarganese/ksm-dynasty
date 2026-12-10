import {
  fetchLeague,
  fetchUserLeaguesNfl,
} from "@/lib/sleeper/api";

/**
 * Find the new Sleeper dynasty league ID for an upcoming season by walking
 * user leagues looking for previous_league_id === oldLeagueId.
 */
export async function findRolloverLeagueId(args: {
  oldLeagueId: string;
  upcomingSeason: number;
  sleeperUserIds: readonly string[];
}): Promise<{
  suggestedLeagueId: string | null;
  candidates: Array<{ leagueId: string; name: string; season: string }>;
  error?: string;
}> {
  const oldId = args.oldLeagueId.trim();
  if (!oldId) {
    return {
      suggestedLeagueId: null,
      candidates: [],
      error: "No previous Sleeper league ID on file.",
    };
  }

  const candidates: Array<{ leagueId: string; name: string; season: string }> =
    [];
  const seen = new Set<string>();

  for (const userId of args.sleeperUserIds) {
    if (!userId || userId.startsWith("seed_") || userId.startsWith("local:")) {
      continue;
    }
    try {
      const leagues = await fetchUserLeaguesNfl(userId, args.upcomingSeason);
      for (const league of leagues) {
        if (seen.has(league.league_id)) continue;
        if (league.previous_league_id === oldId) {
          seen.add(league.league_id);
          candidates.push({
            leagueId: league.league_id,
            name: league.name,
            season: league.season,
          });
        }
      }
    } catch {
      // Keep trying other owners; Sleeper may 404 for some users.
    }
  }

  if (candidates.length === 1) {
    return { suggestedLeagueId: candidates[0].leagueId, candidates };
  }
  if (candidates.length > 1) {
    return {
      suggestedLeagueId: candidates[0].leagueId,
      candidates,
      error:
        "Multiple rollover leagues matched — confirm the correct ID before continuing.",
    };
  }

  // Fallback: if someone already pasted the new ID into settings, verify link.
  try {
    // No automatic guess without user leagues; caller supplies override.
  } catch {
    /* ignore */
  }

  return {
    suggestedLeagueId: null,
    candidates,
    error:
      "Could not auto-find a new Sleeper league. Enter the new league ID manually.",
  };
}

export async function verifyLeagueId(leagueId: string) {
  const trimmed = leagueId.trim();
  if (!trimmed) return { ok: false as const, error: "League ID is required." };
  const league = await fetchLeague(trimmed);
  if (!league) {
    return { ok: false as const, error: `Sleeper league ${trimmed} not found.` };
  }
  return {
    ok: true as const,
    league: {
      leagueId: league.league_id,
      name: league.name,
      season: league.season,
      status: league.status,
      previousLeagueId: league.previous_league_id,
    },
  };
}
