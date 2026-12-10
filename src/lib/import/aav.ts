import { matchPlayer } from "@/lib/import/match-players";
import { parseMoneyToCents } from "@/lib/import/money";
import type { Player } from "@/lib/supabase/types";

export type AavImportMappedRow = {
  rowNumber: number;
  playerName: string;
  position?: string | null;
  nflTeam?: string | null;
  valueRaw: string;
  playerIdOverride?: string | null;
};

export type AavImportPreviewRow = {
  rowNumber: number;
  playerName: string;
  valueCents: number | null;
  playerId: string | null;
  playerMatchStatus: string;
  warnings: string[];
  ready: boolean;
};

export type AavImportDryRun = {
  rows: AavImportPreviewRow[];
  readyCount: number;
  blockedCount: number;
  canConfirm: boolean;
};

export function buildAavImportDryRun(args: {
  rows: AavImportMappedRow[];
  players: Array<
    Pick<Player, "id" | "full_name" | "position" | "nfl_team" | "search_name">
  >;
  minimumSalaryCents: number;
}): AavImportDryRun {
  const preview: AavImportPreviewRow[] = [];

  for (const row of args.rows) {
    const warnings: string[] = [];
    let valueCents = parseMoneyToCents(row.valueRaw);
    if (valueCents == null) {
      warnings.push("Could not parse AAV value.");
    } else if (valueCents < 0) {
      warnings.push("Negative AAV is not allowed.");
      valueCents = null;
    } else if (valueCents === 0) {
      warnings.push(
        `AAV is $0 — stored as $${(args.minimumSalaryCents / 100).toFixed(0)} when used for re-sign.`,
      );
    }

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

    const hardBlocked =
      valueCents == null ||
      !playerId ||
      playerMatchStatus === "ambiguous" ||
      playerMatchStatus === "unmatched" ||
      (playerMatchStatus === "likely" && !row.playerIdOverride);

    preview.push({
      rowNumber: row.rowNumber,
      playerName: row.playerName,
      valueCents,
      playerId,
      playerMatchStatus,
      warnings,
      ready: !hardBlocked,
    });
  }

  const readyCount = preview.filter((r) => r.ready).length;
  const blockedCount = preview.length - readyCount;

  return {
    rows: preview,
    readyCount,
    blockedCount,
    canConfirm: readyCount > 0 && blockedCount === 0,
  };
}
