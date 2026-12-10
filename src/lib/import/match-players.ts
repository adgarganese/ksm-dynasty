import { normalizePlayerSearchName } from "@/lib/sleeper/normalize";
import type { Player, PlayerPosition } from "@/lib/supabase/types";

export type PlayerMatchCandidate = {
  player: Pick<
    Player,
    "id" | "full_name" | "position" | "nfl_team" | "search_name"
  >;
  score: number;
  reason: string;
};

export type PlayerMatchResult = {
  status: "exact" | "likely" | "ambiguous" | "unmatched";
  best: PlayerMatchCandidate | null;
  candidates: PlayerMatchCandidate[];
};

function positionEquals(
  a: string | null | undefined,
  b: string | null | undefined,
) {
  if (!a || !b) return false;
  return a.toUpperCase() === b.toUpperCase();
}

function teamEquals(a: string | null | undefined, b: string | null | undefined) {
  if (!a || !b) return false;
  return a.toUpperCase() === b.toUpperCase();
}

/**
 * Match a spreadsheet/AAV player name (+ optional position/team) to Sleeper players.
 * Scores: name exact + position + team boosts. Ambiguous when top two are close.
 */
export function matchPlayer(args: {
  name: string;
  position?: string | null;
  nflTeam?: string | null;
  players: Array<
    Pick<Player, "id" | "full_name" | "position" | "nfl_team" | "search_name">
  >;
}): PlayerMatchResult {
  const needle = normalizePlayerSearchName(args.name);
  if (!needle) {
    return { status: "unmatched", best: null, candidates: [] };
  }

  const scored: PlayerMatchCandidate[] = [];
  for (const player of args.players) {
    const search =
      player.search_name?.replace(/\s+/g, "") ||
      normalizePlayerSearchName(player.full_name);
    if (!search) continue;

    let score = 0;
    let reason = "name";

    if (search === needle) {
      score = 100;
      reason = "exact name";
    } else if (search.startsWith(needle) || needle.startsWith(search)) {
      score = 70;
      reason = "prefix name";
    } else if (search.includes(needle) || needle.includes(search)) {
      score = 50;
      reason = "partial name";
    } else {
      continue;
    }

    if (positionEquals(player.position, args.position)) {
      score += 20;
      reason += " + position";
    }
    if (teamEquals(player.nfl_team, args.nflTeam)) {
      score += 10;
      reason += " + team";
    }

    scored.push({ player, score, reason });
  }

  scored.sort((a, b) => b.score - a.score || a.player.full_name.localeCompare(b.player.full_name));
  const top = scored.slice(0, 5);
  const best = top[0] ?? null;

  if (!best || best.score < 70) {
    return { status: "unmatched", best, candidates: top };
  }

  const second = top[1];
  if (second && best.score - second.score < 15) {
    return { status: "ambiguous", best, candidates: top };
  }

  if (
    best.score >= 120 ||
    (best.score >= 100 && positionEquals(best.player.position, args.position as PlayerPosition | null))
  ) {
    return { status: "exact", best, candidates: top };
  }

  return { status: "likely", best, candidates: top };
}
