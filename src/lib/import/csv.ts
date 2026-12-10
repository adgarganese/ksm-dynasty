import Papa from "papaparse";

export type ParsedCsv = {
  headers: string[];
  rows: Record<string, string>[];
  errors: string[];
};

/** Parse a CSV string into header + row objects (string values). */
export function parseCsvText(text: string): ParsedCsv {
  const result = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (header) => header.trim(),
    transform: (value) => (typeof value === "string" ? value.trim() : value),
  });

  const headers = (result.meta.fields ?? []).filter(Boolean);
  const errors = result.errors.map(
    (err) => `Row ${err.row ?? "?"}: ${err.message}`,
  );

  const rows = (result.data ?? []).filter((row) =>
    Object.values(row).some((v) => String(v ?? "").trim().length > 0),
  );

  return { headers, rows, errors };
}

/** Guess which CSV header matches a list of aliases (case-insensitive). */
export function guessColumn(
  headers: string[],
  aliases: string[],
): string | null {
  const normalized = headers.map((h) => ({
    raw: h,
    key: h.toLowerCase().replace(/[^a-z0-9]+/g, ""),
  }));
  for (const alias of aliases) {
    const aliasKey = alias.toLowerCase().replace(/[^a-z0-9]+/g, "");
    const hit = normalized.find((h) => h.key === aliasKey);
    if (hit) return hit.raw;
  }
  for (const alias of aliases) {
    const aliasKey = alias.toLowerCase().replace(/[^a-z0-9]+/g, "");
    const hit = normalized.find(
      (h) => h.key.includes(aliasKey) || aliasKey.includes(h.key),
    );
    if (hit) return hit.raw;
  }
  return null;
}

export const CONTRACT_COLUMN_ALIASES = {
  player: ["player", "playername", "name", "fullname"],
  /** Prefer team_name over owner for the long CSV (owner is last-name only). */
  team: ["teamname", "team", "franchise", "teamowner", "owner"],
  owner: ["owner", "ownername", "manager"],
  salary: ["salary", "aav", "cap", "cost", "dollars", "amount"],
  contractYear: [
    "contractyear",
    "year",
    "currentyear",
    "yearofcontract",
    "yr",
  ],
  finalSeason: [
    "finalseason",
    "expiresafter",
    "expireseason",
    "lastseason",
    "endyear",
  ],
  acquisitionType: [
    "acquisition",
    "acquisitiontype",
    "howacquired",
    "type",
    "source",
  ],
  position: ["position", "pos"],
  nflTeam: ["nflteam", "nfl", "proteam", "teamabbr"],
} as const;

export const AAV_COLUMN_ALIASES = {
  player: ["player", "playername", "name"],
  position: ["position", "pos"],
  nflTeam: ["team", "nflteam", "nfl", "proteam"],
  value: ["aav", "value", "auctionvalue", "avg", "price", "salary"],
} as const;
