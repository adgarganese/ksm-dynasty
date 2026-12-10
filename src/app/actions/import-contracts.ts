"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { writeAuditLog } from "@/lib/audit/write";
import { requireCommissioner } from "@/lib/auth/require-commissioner";
import {
  buildContractImportDryRun,
  type ContractImportMappedRow,
} from "@/lib/import/contracts";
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
  baselineTimestamp?: string;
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

export async function dryRunContractImportAction(
  rows: ContractImportMappedRow[],
): Promise<ImportDryRunState> {
  const auth = await requireCommissioner();
  if ("error" in auth) return { error: auth.error };

  const parsed = z.array(mappedRowSchema).safeParse(rows);
  if (!parsed.success) {
    return { error: "Import rows were invalid." };
  }

  try {
    const ctx = await loadImportContext(auth);
    const dryRun = buildContractImportDryRun({
      rows: parsed.data,
      players: ctx.players,
      teams: ctx.teams,
      currentSeason: ctx.season.season,
      contractLengthSeasons: ctx.settings.contract_length_seasons,
      minimumSalaryCents: ctx.settings.minimum_salary_cents,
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
    const dryRun = buildContractImportDryRun({
      rows: parsed.data,
      players: ctx.players,
      teams: ctx.teams,
      currentSeason: ctx.season.season,
      contractLengthSeasons: ctx.settings.contract_length_seasons,
      minimumSalaryCents: ctx.settings.minimum_salary_cents,
      sleeperPresence: ctx.sleeperPresence,
    });

    if (!dryRun.canConfirm) {
      return {
        error: `Fix ${dryRun.blockedCount} blocked row(s) before confirming.`,
      };
    }

    const baseline =
      args.baselineTimestamp?.trim() || new Date().toISOString();

    const inserts = dryRun.rows.map((row) => ({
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
        baseline_timestamp: settingsAfter.baseline_timestamp,
        contract_ids: (created ?? []).map((c) => c.id),
      } as Json,
      reason: reason.data,
    });

    revalidatePath("/commissioner/import");
    revalidatePath("/commissioner/contracts");
    revalidatePath("/commissioner/settings");
    revalidatePath("/commissioner/sync");
    revalidatePath("/more");
    revalidatePath("/");

    return {
      success: `Imported ${created?.length ?? inserts.length} contracts and set the sync baseline.`,
      createdCount: created?.length ?? inserts.length,
      baselineTimestamp: settingsAfter.baseline_timestamp ?? baseline,
    };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Import failed.",
    };
  }
}
