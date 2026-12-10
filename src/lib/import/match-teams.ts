import {
  buildDefaultTeamLabelMap,
  normalizeTeamLabel,
} from "@/lib/import/spreadsheet-teams";
import type { Team } from "@/lib/supabase/types";

export type TeamMatchResult = {
  status: "exact" | "likely" | "ambiguous" | "unmatched";
  best: Pick<Team, "id" | "name" | "sleeper_username"> | null;
  candidates: Array<{
    team: Pick<Team, "id" | "name" | "sleeper_username">;
    score: number;
    reason: string;
  }>;
};

/**
 * Match spreadsheet team/owner text to a league team by:
 * 1) explicit label→teamId map (commissioner import mapping),
 * 2) team name or Sleeper username.
 */
export function matchTeam(args: {
  label: string;
  teams: Array<Pick<Team, "id" | "name" | "sleeper_username">>;
  /** Normalized label → team UUID from the import team-map step. */
  labelToTeamId?: Record<string, string>;
}): TeamMatchResult {
  const needle = normalizeTeamLabel(args.label);
  if (!needle) {
    return { status: "unmatched", best: null, candidates: [] };
  }

  if (args.labelToTeamId) {
    const mappedId = args.labelToTeamId[needle];
    if (mappedId) {
      const team = args.teams.find((t) => t.id === mappedId) ?? null;
      if (team) {
        return {
          status: "exact",
          best: team,
          candidates: [{ team, score: 100, reason: "explicit team map" }],
        };
      }
    }
  }

  const scored: TeamMatchResult["candidates"] = [];
  for (const team of args.teams) {
    const nameKey = normalizeTeamLabel(team.name);
    const userKey = team.sleeper_username
      ? normalizeTeamLabel(team.sleeper_username)
      : "";

    let score = 0;
    let reason = "";
    if (nameKey && nameKey === needle) {
      score = 100;
      reason = "exact team name";
    } else if (userKey && userKey === needle) {
      score = 100;
      reason = "exact sleeper username";
    } else if (nameKey && (nameKey.includes(needle) || needle.includes(nameKey))) {
      score = 70;
      reason = "partial team name";
    } else if (
      userKey &&
      (userKey.includes(needle) || needle.includes(userKey))
    ) {
      score = 65;
      reason = "partial sleeper username";
    } else {
      continue;
    }

    scored.push({ team, score, reason });
  }

  scored.sort(
    (a, b) => b.score - a.score || a.team.name.localeCompare(b.team.name),
  );
  const top = scored.slice(0, 5);
  const best = top[0]?.team ?? null;
  if (!best || !top[0] || top[0].score < 65) {
    return { status: "unmatched", best, candidates: top };
  }
  const second = top[1];
  if (second && top[0].score - second.score < 15) {
    return { status: "ambiguous", best, candidates: top };
  }
  return {
    status: top[0].score >= 100 ? "exact" : "likely",
    best,
    candidates: top,
  };
}

/** Suggest a site team for a spreadsheet label using the default local mapping. */
export function suggestTeamIdForLabel(args: {
  label: string;
  teams: Array<Pick<Team, "id" | "name" | "sleeper_username">>;
}): string | null {
  const map = buildDefaultTeamLabelMap({ teams: args.teams });
  return map[normalizeTeamLabel(args.label)] ?? null;
}
