"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { writeAuditLog } from "@/lib/audit/write";
import { requireCommissioner } from "@/lib/auth/require-commissioner";
import {
  buildContractImportDryRun,
  readyContractImportRows,
  unresolvedContractImportRows,
  type ContractImportMappedRow,
} from "@/lib/import/contracts";
import {
  ANDREW_TEAM,
  buildDefaultTeamLabelMap,
  normalizeTeamLabel,
  SPREADSHEET_TEAMS,
} from "@/lib/import/spreadsheet-teams";
import { fetchLeagueRosters } from "@/lib/sleeper/api";
import {
  buildRosterPresence,
  rosterIdToTeamId,
} from "@/lib/sync/teams";
import type { Json } from "@/lib/supabase/types";

export type ImportDryRunState = {
  error?: string;
  dryRun?: ReturnType<typeof buildContractImportDryRun>;
};

export type ImportConfirmState = {
  error?: string;
  success?: string;
  createdCount?: number;
  queuedCount?: number;
  baselineTimestamp?: string;
};

export type ApplySpreadsheetTeamNamesState = {
  error?: string;
  success?: string;
  renamedCount?: number;
};

const mappedRowSchema = z.object({
  rowNumber: z.number().int().positive(),
  playerName: z.string().min(1),
  teamLabel: z.string().min(1),
  salaryRaw: z.string().min(1),
  contractYearRaw: z.string().nullable().optional(),
  finalSeasonRaw: z.string().nullable().optional(),
  acquisitionRaw: z.string().nullable().optional(),
  position: z.string().nullable().optional(),
  nflTeam: z.string().nullable().optional(),
  playerIdOverride: z.string().nullable().optional(),
  teamIdOverride: z.string().nullable().optional(),
});

function normalizeLabelMap(
  raw: Record<string, string> | null | undefined,
): Record<string, string> | undefined {
  if (!raw) return undefined;
  const out: Record<string, string> = {};
  for (const [label, teamId] of Object.entries(raw)) {
    const key = normalizeTeamLabel(label);
    const id = teamId.trim();
    if (!key || !id) continue;
    out[key] = id;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

async function loadImportContext(
  auth: Exclude<Awaited<ReturnType<typeof requireCommissioner>>, { error: string }>,
) {
  const [
    { data: settings, error: settingsError },
    { data: season, error: seasonError },
    { data: players, error: playersError },
    { data: teams, error: teamsError },
  ] = await Promise.all([
    auth.supabase.from("league_settings").select("*").limit(1).maybeSingle(),
    auth.supabase
      .from("seasons")
      .select("*")
      .eq("is_current", true)
      .maybeSingle(),
    auth.supabase
      .from("players")
      .select("id, full_name, position, nfl_team, search_name"),
    auth.supabase.from("teams").select("id, name, sleeper_username, sleeper_roster_id"),
  ]);

  if (settingsError) throw new Error(settingsError.message);
  if (seasonError) throw new Error(seasonError.message);
  if (playersError) throw new Error(playersError.message);
  if (teamsError) throw new Error(teamsError.message);
  if (!settings) throw new Error("League settings missing.");
  if (!season) throw new Error("No current season. Seed or create one first.");

  let sleeperPresence:
    | Array<{ teamId: string; playerIds: string[] }>
    | undefined;

  const leagueId = settings.sleeper_league_id;
  if (leagueId && teams) {
    try {
      const rosters = (await fetchLeagueRosters(leagueId)) ?? [];
      const map = rosterIdToTeamId(teams);
      const presence = buildRosterPresence(rosters, map);
      sleeperPresence = presence.map((p) => ({
        teamId: p.teamId,
        playerIds: [...p.allOnRoster],
      }));
    } catch {
      sleeperPresence = undefined;
    }
  }

  return {
    settings,
    season,
    players: players ?? [],
    teams: teams ?? [],
    sleeperPresence,
  };
}

export async function dryRunContractImportAction(args: {
  rows: ContractImportMappedRow[];
  labelToTeamId?: Record<string, string> | null;
}): Promise<ImportDryRunState> {
  const auth = await requireCommissioner();
  if ("error" in auth) return { error: auth.error };

  const parsed = z.array(mappedRowSchema).safeParse(args.rows);
  if (!parsed.success) {
    return { error: "Import rows were invalid." };
  }

  try {
    const ctx = await loadImportContext(auth);
    const explicit = normalizeLabelMap(args.labelToTeamId ?? undefined);
    const labelToTeamId =
      explicit ?? buildDefaultTeamLabelMap({ teams: ctx.teams });
    const dryRun = buildContractImportDryRun({
      rows: parsed.data,
      players: ctx.players,
      teams: ctx.teams,
      currentSeason: ctx.season.season,
      contractLengthSeasons: ctx.settings.contract_length_seasons,
      minimumSalaryCents: ctx.settings.minimum_salary_cents,
      labelToTeamId,
      sleeperPresence: ctx.sleeperPresence,
    });
    return { dryRun };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Dry run failed.",
    };
  }
}

export async function confirmContractImportAction(args: {
  rows: ContractImportMappedRow[];
  labelToTeamId?: Record<string, string> | null;
  /** When true, import ready rows and queue the rest as discrepancies. */
  importReadyOnly?: boolean;
  replaceActiveContracts?: boolean;
  baselineTimestamp?: string | null;
  reason: string;
}): Promise<ImportConfirmState> {
  const auth = await requireCommissioner();
  if ("error" in auth) return { error: auth.error };

  const reason = z.string().trim().min(1).max(500).safeParse(args.reason);
  if (!reason.success) {
    return { error: "Add a note for the audit log." };
  }

  const parsed = z.array(mappedRowSchema).safeParse(args.rows);
  if (!parsed.success) return { error: "Import rows were invalid." };

  try {
    const ctx = await loadImportContext(auth);
    const explicit = normalizeLabelMap(args.labelToTeamId ?? undefined);
    const labelToTeamId =
      explicit ?? buildDefaultTeamLabelMap({ teams: ctx.teams });
    const dryRun = buildContractImportDryRun({
      rows: parsed.data,
      players: ctx.players,
      teams: ctx.teams,
      currentSeason: ctx.season.season,
      contractLengthSeasons: ctx.settings.contract_length_seasons,
      minimumSalaryCents: ctx.settings.minimum_salary_cents,
      labelToTeamId,
      sleeperPresence: ctx.sleeperPresence,
    });

    const readyOnly = Boolean(args.importReadyOnly);
    if (!readyOnly && !dryRun.canConfirm) {
      return {
        error: `Fix ${dryRun.blockedCount} blocked row(s) before confirming, or use “Import ready + queue rest”.`,
      };
    }

    const readyRows = readyContractImportRows(dryRun);
    if (readyRows.length === 0) {
      return { error: "No ready rows to import." };
    }

    if (args.replaceActiveContracts) {
      const { error: releaseError } = await auth.supabase
        .from("contracts")
        .update({ status: "released", notes: "Replaced by spreadsheet import" })
        .eq("status", "active");
      if (releaseError) {
        return { error: `Could not clear prior active contracts: ${releaseError.message}` };
      }
    }

    const baseline =
      args.baselineTimestamp?.trim() || new Date().toISOString();

    const inserts = readyRows.map((row) => ({
      player_id: row.playerId!,
      team_id: row.teamId!,
      salary_cents: row.salaryCents!,
      first_season: row.firstSeason!,
      last_season: row.lastSeason!,
      acquisition_type: row.acquisitionType,
      status: "active" as const,
      notes: `Imported from spreadsheet (row ${row.rowNumber})`,
    }));

    const { data: created, error: insertError } = await auth.supabase
      .from("contracts")
      .insert(inserts)
      .select("id");

    if (insertError) {
      return { error: insertError.message };
    }

    const unresolved = unresolvedContractImportRows(dryRun);
    let queuedCount = 0;
    if (unresolved.length > 0) {
      const discrepancyRows = unresolved.map((row) => ({
        team_id: row.teamId,
        player_id: row.playerId,
        status: "open" as const,
        kind: "import_unresolved_player",
        suggested_fix:
          "Match the spreadsheet player to a Sleeper player ID (refresh player DB, then re-import or use the contract editor).",
        details: {
          row_number: row.rowNumber,
          player_name: row.playerName,
          team_label: row.teamLabel,
          salary_cents: row.salaryCents,
          warnings: row.warnings,
          player_match_status: row.playerMatchStatus,
          team_match_status: row.teamMatchStatus,
        } as Json,
      }));
      const { data: queued, error: queueError } = await auth.supabase
        .from("discrepancies")
        .insert(discrepancyRows)
        .select("id");
      if (queueError) {
        return {
          error: `Contracts inserted but unresolved queue failed: ${queueError.message}`,
        };
      }
      queuedCount = queued?.length ?? discrepancyRows.length;
    }

    const { data: settingsAfter, error: baselineError } = await auth.supabase
      .from("league_settings")
      .update({ baseline_timestamp: baseline })
      .eq("id", ctx.settings.id)
      .select("*")
      .single();

    if (baselineError) {
      return {
        error: `Contracts inserted but baseline failed: ${baselineError.message}`,
      };
    }

    await writeAuditLog({
      actor: auth.profile,
      action: "import_contracts",
      entityType: "contracts",
      entityId: null,
      beforeValue: {
        baseline_timestamp: ctx.settings.baseline_timestamp,
      } as Json,
      afterValue: {
        created_count: created?.length ?? inserts.length,
        queued_unresolved: queuedCount,
        baseline_timestamp: settingsAfter.baseline_timestamp,
        contract_ids: (created ?? []).map((c) => c.id),
        andrew_team: ANDREW_TEAM.teamName,
      } as Json,
      reason: reason.data,
    });

    revalidatePath("/commissioner/import");
    revalidatePath("/commissioner/contracts");
    revalidatePath("/commissioner/settings");
    revalidatePath("/commissioner/sync");
    revalidatePath("/more");
    revalidatePath("/");
    revalidatePath("/teams");

    return {
      success: `Imported ${created?.length ?? inserts.length} contracts${
        queuedCount > 0 ? ` and queued ${queuedCount} unresolved player(s)` : ""
      } and set the sync baseline.`,
      createdCount: created?.length ?? inserts.length,
      queuedCount,
      baselineTimestamp: settingsAfter.baseline_timestamp ?? baseline,
    };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Import failed.",
    };
  }
}

/**
 * Rename local seed teams to spreadsheet nicknames (K.YARD, etc.) using the
 * fixed ownerone→Garganese mapping. Safe to re-run.
 */
export async function applySpreadsheetTeamNamesAction(args: {
  reason: string;
}): Promise<ApplySpreadsheetTeamNamesState> {
  const auth = await requireCommissioner();
  if ("error" in auth) return { error: auth.error };

  const reason = z.string().trim().min(1).max(500).safeParse(args.reason);
  if (!reason.success) {
    return { error: "Add a note for the audit log." };
  }

  try {
    const { data: teams, error } = await auth.supabase
      .from("teams")
      .select("id, name, sleeper_username");
    if (error) return { error: error.message };

    let renamedCount = 0;
    const before: Json = {};
    const after: Json = {};

    for (const sheet of SPREADSHEET_TEAMS) {
      const team = (teams ?? []).find(
        (t) =>
          t.sleeper_username?.toLowerCase() ===
            sheet.localSleeperUsername.toLowerCase() ||
          normalizeTeamLabel(t.name) ===
            normalizeTeamLabel(sheet.localSeedName) ||
          normalizeTeamLabel(t.name) === normalizeTeamLabel(sheet.teamName),
      );
      if (!team) continue;
      if (team.name === sheet.teamName) continue;

      before[team.id] = team.name;
      const { error: updateError } = await auth.supabase
        .from("teams")
        .update({ name: sheet.teamName })
        .eq("id", team.id);
      if (updateError) return { error: updateError.message };
      after[team.id] = sheet.teamName;
      renamedCount += 1;
    }

    if (renamedCount > 0) {
      await writeAuditLog({
        actor: auth.profile,
        action: "rename_teams_to_spreadsheet",
        entityType: "teams",
        entityId: null,
        beforeValue: before,
        afterValue: after,
        reason: reason.data,
      });
    }

    revalidatePath("/commissioner/import");
    revalidatePath("/commissioner/claims");
    revalidatePath("/teams");
    revalidatePath("/");

    return {
      success:
        renamedCount > 0
          ? `Renamed ${renamedCount} team(s) to spreadsheet nicknames (Andrew → ${ANDREW_TEAM.teamName}).`
          : "Team names already match the spreadsheet mapping.",
      renamedCount,
    };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Rename failed.",
    };
  }
}
