import { matchPlayer } from "@/lib/import/match-players";
import { matchTeam } from "@/lib/import/match-teams";
import { parseMoneyToCents } from "@/lib/import/money";
import type {
  AcquisitionType,
  Player,
  Team,
} from "@/lib/supabase/types";

const ACQUISITION_TYPES = new Set<AcquisitionType>([
  "rookie_draft",
  "free_agent",
  "aav_resign",
  "initial_import",
  "commissioner_adjustment",
]);

export type ContractImportMappedRow = {
  rowNumber: number;
  playerName: string;
  teamLabel: string;
  salaryRaw: string;
  contractYearRaw?: string | null;
  finalSeasonRaw?: string | null;
  acquisitionRaw?: string | null;
  position?: string | null;
  nflTeam?: string | null;
  /** Manual overrides from the review UI. */
  playerIdOverride?: string | null;
  teamIdOverride?: string | null;
};

export type ContractImportPreviewRow = {
  rowNumber: number;
  playerName: string;
  teamLabel: string;
  salaryCents: number | null;
  firstSeason: number | null;
  lastSeason: number | null;
  acquisitionType: AcquisitionType;
  playerId: string | null;
  playerMatchStatus: string;
  teamId: string | null;
  teamMatchStatus: string;
  warnings: string[];
  ready: boolean;
};

export type ContractImportCrossCheck = {
  sleeperWithoutImport: Array<{
    teamId: string;
    teamName: string;
    playerId: string;
    playerName: string;
  }>;
  importNotOnSleeper: Array<{
    rowNumber: number;
    teamId: string;
    playerId: string;
    playerName: string;
  }>;
};

export type ContractImportDryRun = {
  rows: ContractImportPreviewRow[];
  readyCount: number;
  warningCount: number;
  blockedCount: number;
  crossCheck: ContractImportCrossCheck;
  canConfirm: boolean;
};

export function parseAcquisitionType(
  raw: string | null | undefined,
): AcquisitionType {
  if (!raw?.trim()) return "initial_import";
  const key = raw
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  if (ACQUISITION_TYPES.has(key as AcquisitionType)) {
    return key as AcquisitionType;
  }
  if (key.includes("free") || key.includes("waiver") || key === "fa") {
    return "free_agent";
  }
  if (key.includes("rookie") || key.includes("draft")) {
    return "rookie_draft";
  }
  if (key.includes("aav") || key.includes("resign") || key.includes("re_sign")) {
    return "aav_resign";
  }
  return "initial_import";
}

export function seasonsFromImportFields(args: {
  contractYearRaw?: string | null;
  finalSeasonRaw?: string | null;
  currentSeason: number;
  contractLengthSeasons: number;
}): { firstSeason: number | null; lastSeason: number | null; error?: string } {
  const length = args.contractLengthSeasons;
  const finalRaw = args.finalSeasonRaw?.trim();
  const yearRaw = args.contractYearRaw?.trim();

  if (finalRaw) {
    const last = Number(finalRaw);
    if (!Number.isInteger(last) || last < 2000 || last > 2100) {
      return {
        firstSeason: null,
        lastSeason: null,
        error: "Final season must be a year like 2028.",
      };
    }
    return { firstSeason: last - length + 1, lastSeason: last };
  }

  if (yearRaw) {
    const year = Number(yearRaw);
    if (!Number.isInteger(year) || year < 1 || year > length) {
      return {
        firstSeason: null,
        lastSeason: null,
        error: `Contract year must be 1–${length}.`,
      };
    }
    const firstSeason = args.currentSeason - (year - 1);
    return {
      firstSeason,
      lastSeason: firstSeason + length - 1,
    };
  }

  return {
    firstSeason: null,
    lastSeason: null,
    error: "Provide contract year (1–3) or final season.",
  };
}

export function buildContractImportDryRun(args: {
  rows: ContractImportMappedRow[];
  players: Array<
    Pick<Player, "id" | "full_name" | "position" | "nfl_team" | "search_name">
  >;
  teams: Array<Pick<Team, "id" | "name" | "sleeper_username">>;
  currentSeason: number;
  contractLengthSeasons: number;
  minimumSalaryCents: number;
  /** Normalized spreadsheet label → site team id (from import team-map step). */
  labelToTeamId?: Record<string, string>;
  /** Optional live Sleeper roster presence for cross-check. */
  sleeperPresence?: Array<{
    teamId: string;
    playerIds: string[];
  }>;
  playerNamesById?: Record<string, string>;
}): ContractImportDryRun {
  const teamById = new Map(args.teams.map((t) => [t.id, t]));
  const previewRows: ContractImportPreviewRow[] = [];

  for (const row of args.rows) {
    const warnings: string[] = [];
    const salaryCents = parseMoneyToCents(row.salaryRaw);
    if (salaryCents == null) {
      warnings.push("Could not parse salary.");
    } else if (salaryCents < args.minimumSalaryCents) {
      warnings.push(
        `Salary below minimum; will use $${(args.minimumSalaryCents / 100).toFixed(0)}.`,
      );
    }

    const seasons = seasonsFromImportFields({
      contractYearRaw: row.contractYearRaw,
      finalSeasonRaw: row.finalSeasonRaw,
      currentSeason: args.currentSeason,
      contractLengthSeasons: args.contractLengthSeasons,
    });
    if (seasons.error) warnings.push(seasons.error);

    let playerId = row.playerIdOverride ?? null;
    let playerMatchStatus = playerId ? "manual" : "unmatched";
    if (!playerId) {
      const match = matchPlayer({
        name: row.playerName,
        position: row.position,
        nflTeam: row.nflTeam,
        players: args.players,
      });
      playerMatchStatus = match.status;
      playerId = match.best?.player.id ?? null;
      if (match.status === "ambiguous") {
        warnings.push("Multiple player matches — confirm the correct one.");
      } else if (match.status === "unmatched") {
        warnings.push("No player match found.");
      } else if (match.status === "likely") {
        warnings.push("Low-confidence player match — confirm.");
      }
    }

    let teamId = row.teamIdOverride ?? null;
    let teamMatchStatus = teamId ? "manual" : "unmatched";
    if (!teamId) {
      const match = matchTeam({
        label: row.teamLabel,
        teams: args.teams,
        labelToTeamId: args.labelToTeamId,
      });
      teamMatchStatus = match.status;
      teamId = match.best?.id ?? null;
      if (match.status === "ambiguous") {
        warnings.push("Multiple team matches — confirm the correct one.");
      } else if (match.status === "unmatched") {
        warnings.push("No team match found.");
      }
    }

    const acquisitionType = parseAcquisitionType(row.acquisitionRaw);
    const resolvedSalary =
      salaryCents == null
        ? null
        : Math.max(salaryCents, args.minimumSalaryCents);

    // Soft warnings (e.g. below-minimum auto-bump) still allow ready.
    const hardBlocked =
      resolvedSalary == null ||
      seasons.firstSeason == null ||
      seasons.lastSeason == null ||
      !playerId ||
      !teamId ||
      playerMatchStatus === "ambiguous" ||
      playerMatchStatus === "unmatched" ||
      (playerMatchStatus === "likely" && !row.playerIdOverride) ||
      teamMatchStatus === "ambiguous" ||
      teamMatchStatus === "unmatched";

    previewRows.push({
      rowNumber: row.rowNumber,
      playerName: row.playerName,
      teamLabel: row.teamLabel,
      salaryCents: resolvedSalary,
      firstSeason: seasons.firstSeason,
      lastSeason: seasons.lastSeason,
      acquisitionType,
      playerId,
      playerMatchStatus,
      teamId,
      teamMatchStatus,
      warnings,
      ready: !hardBlocked,
    });
  }

  const importByTeamPlayer = new Map<string, ContractImportPreviewRow>();
  for (const row of previewRows) {
    if (row.ready && row.playerId && row.teamId) {
      importByTeamPlayer.set(`${row.teamId}:${row.playerId}`, row);
    }
  }

  const crossCheck: ContractImportCrossCheck = {
    sleeperWithoutImport: [],
    importNotOnSleeper: [],
  };

  if (args.sleeperPresence) {
    const presenceKeys = new Set<string>();
    for (const presence of args.sleeperPresence) {
      for (const playerId of presence.playerIds) {
        const key = `${presence.teamId}:${playerId}`;
        presenceKeys.add(key);
        if (!importByTeamPlayer.has(key)) {
          crossCheck.sleeperWithoutImport.push({
            teamId: presence.teamId,
            teamName: teamById.get(presence.teamId)?.name ?? presence.teamId,
            playerId,
            playerName:
              args.playerNamesById?.[playerId] ??
              args.players.find((p) => p.id === playerId)?.full_name ??
              playerId,
          });
        }
      }
    }

    for (const row of previewRows) {
      if (!row.ready || !row.playerId || !row.teamId) continue;
      const key = `${row.teamId}:${row.playerId}`;
      if (!presenceKeys.has(key)) {
        crossCheck.importNotOnSleeper.push({
          rowNumber: row.rowNumber,
          teamId: row.teamId,
          playerId: row.playerId,
          playerName: row.playerName,
        });
      }
    }
  }

  const readyCount = previewRows.filter((r) => r.ready).length;
  const blockedCount = previewRows.length - readyCount;
  const warningCount = previewRows.filter((r) => r.warnings.length > 0).length;

  return {
    rows: previewRows,
    readyCount,
    warningCount,
    blockedCount,
    crossCheck,
    /** Full confirm only when every row is ready. Ready-only import is allowed separately. */
    canConfirm: readyCount > 0 && blockedCount === 0,
  };
}

/** Rows that matched a player/team and can be written on confirm. */
export function readyContractImportRows(dryRun: ContractImportDryRun) {
  return dryRun.rows.filter((row) => row.ready);
}

/** Blocked rows to queue as import discrepancies. */
export function unresolvedContractImportRows(dryRun: ContractImportDryRun) {
  return dryRun.rows.filter((row) => !row.ready);
}
