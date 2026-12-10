/**
 * League spreadsheet owners/teams from ksm-salaries-long.csv.
 * Local seed maps these onto demo Sleeper usernames ownerone…ownertwelve.
 */

export type SpreadsheetTeam = {
  owner: string;
  teamName: string;
  /** Demo claim username when SLEEPER_LEAGUE_ID is unset. */
  localSleeperUsername: string;
  /** Previous Phase 3 seed display name (before spreadsheet rename). */
  localSeedName: string;
};

/**
 * Fixed arbitrary mapping for local testing.
 * Garganese / K.YARD → ownerone (Midnight Express) so Andrew’s existing
 * Midnight Express claim keeps working after rename.
 */
export const SPREADSHEET_TEAMS: readonly SpreadsheetTeam[] = [
  {
    owner: "Garganese",
    teamName: "K.YARD",
    localSleeperUsername: "ownerone",
    localSeedName: "Midnight Express",
  },
  {
    owner: "Beye",
    teamName: "JSN Vorhees",
    localSleeperUsername: "ownertwo",
    localSeedName: "Gridiron Guild",
  },
  {
    owner: "Bessette",
    teamName: "Laces Out",
    localSleeperUsername: "ownerthree",
    localSeedName: "Cap Crushers",
  },
  {
    owner: "Boudreau",
    teamName: "Average Joe's",
    localSleeperUsername: "ownerfour",
    localSeedName: "Salary Snipers",
  },
  {
    owner: "Cote",
    teamName: "Boutte-tang",
    localSleeperUsername: "ownerfive",
    localSeedName: "Dynasty Dogs",
  },
  {
    owner: "Delmonico",
    teamName: "Bad Bowers Movement",
    localSleeperUsername: "ownersix",
    localSeedName: "Waiver Warriors",
  },
  {
    owner: "McShane",
    teamName: "Deport the Competition",
    localSleeperUsername: "ownerseven",
    localSeedName: "Trade Titans",
  },
  {
    owner: "Moore",
    teamName: "Empire In the Making",
    localSleeperUsername: "ownereight",
    localSeedName: "Rookie Royals",
  },
  {
    owner: "Murphy",
    teamName: "PMQ2x",
    localSleeperUsername: "ownernine",
    localSeedName: "Flex Factory",
  },
  {
    owner: "Rossi",
    teamName: "Your Sisters Azz",
    localSleeperUsername: "ownerten",
    localSeedName: "IR Island",
  },
  {
    owner: "Wilson",
    teamName: "Wadd Sqaud",
    localSleeperUsername: "ownereleven",
    localSeedName: "PPR Pacers",
  },
  {
    owner: "Winpenny",
    teamName: "Team Fantasyfatigue",
    localSleeperUsername: "ownertwelve",
    localSeedName: "Commissioner Club",
  },
] as const;

export const ANDREW_TEAM = SPREADSHEET_TEAMS[0]!;

export function normalizeTeamLabel(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

/** Labels that should resolve to a spreadsheet franchise (owner or team nickname). */
export function spreadsheetLabelKeys(team: SpreadsheetTeam): string[] {
  return [
    normalizeTeamLabel(team.teamName),
    normalizeTeamLabel(team.owner),
    normalizeTeamLabel(team.localSleeperUsername),
    normalizeTeamLabel(team.localSeedName),
  ].filter(Boolean);
}

/**
 * Build label → teamId from current DB teams using the local seed mapping
 * (match by sleeper username, then seed name, then spreadsheet name).
 */
export function buildDefaultTeamLabelMap(args: {
  teams: Array<{
    id: string;
    name: string;
    sleeper_username: string | null;
  }>;
}): Record<string, string> {
  const byUsername = new Map<string, string>();
  const byName = new Map<string, string>();
  for (const team of args.teams) {
    if (team.sleeper_username) {
      byUsername.set(normalizeTeamLabel(team.sleeper_username), team.id);
    }
    byName.set(normalizeTeamLabel(team.name), team.id);
  }

  const map: Record<string, string> = {};
  for (const sheet of SPREADSHEET_TEAMS) {
    const teamId =
      byUsername.get(normalizeTeamLabel(sheet.localSleeperUsername)) ??
      byName.get(normalizeTeamLabel(sheet.teamName)) ??
      byName.get(normalizeTeamLabel(sheet.localSeedName)) ??
      null;
    if (!teamId) continue;
    for (const key of spreadsheetLabelKeys(sheet)) {
      map[key] = teamId;
    }
  }
  return map;
}

/** Unique team labels found in mapped CSV rows (preserves first-seen order). */
export function uniqueTeamLabels(labels: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of labels) {
    const label = raw.trim();
    if (!label) continue;
    const key = normalizeTeamLabel(label);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(label);
  }
  return out;
}
