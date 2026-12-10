"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { writeAuditLog } from "@/lib/audit/write";
import { requireCommissioner } from "@/lib/auth/require-commissioner";
import {
  buildAavImportDryRun,
  type AavImportMappedRow,
} from "@/lib/import/aav";
import { fetchAllImportPlayers } from "@/lib/supabase/fetch-all";
import type { Json } from "@/lib/supabase/types";

export type AavDryRunState = {
  error?: string;
  dryRun?: ReturnType<typeof buildAavImportDryRun>;
};

export type AavConfirmState = {
  error?: string;
  success?: string;
  uploadId?: string;
  rowCount?: number;
};

const mappedRowSchema = z.object({
  rowNumber: z.number().int().positive(),
  playerName: z.string().min(1),
  position: z.string().nullable().optional(),
  nflTeam: z.string().nullable().optional(),
  valueRaw: z.string().min(1),
  playerIdOverride: z.string().nullable().optional(),
});

export async function dryRunAavImportAction(
  rows: AavImportMappedRow[],
): Promise<AavDryRunState> {
  const auth = await requireCommissioner();
  if ("error" in auth) return { error: auth.error };

  const parsed = z.array(mappedRowSchema).safeParse(rows);
  if (!parsed.success) return { error: "AAV rows were invalid." };

  const { data: settings } = await auth.supabase
    .from("league_settings")
    .select("*")
    .limit(1)
    .maybeSingle();

  if (!settings) return { error: "League settings missing." };

  let players;
  try {
    players = await fetchAllImportPlayers(auth.supabase);
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to load players." };
  }

  return {
    dryRun: buildAavImportDryRun({
      rows: parsed.data,
      players,
      minimumSalaryCents: settings.minimum_salary_cents,
    }),
  };
}

export async function confirmAavImportAction(args: {
  rows: AavImportMappedRow[];
  season: number;
  fileName?: string | null;
  reason: string;
}): Promise<AavConfirmState> {
  const auth = await requireCommissioner();
  if ("error" in auth) return { error: auth.error };

  const reason = z.string().trim().min(1).max(500).safeParse(args.reason);
  const season = z.number().int().min(2000).max(2100).safeParse(args.season);
  if (!reason.success) return { error: "Add a note for the audit log." };
  if (!season.success) return { error: "Pick a valid season for this AAV file." };

  const parsed = z.array(mappedRowSchema).safeParse(args.rows);
  if (!parsed.success) return { error: "AAV rows were invalid." };

  const { data: settings } = await auth.supabase
    .from("league_settings")
    .select("*")
    .limit(1)
    .maybeSingle();

  if (!settings) return { error: "League settings missing." };

  let players;
  try {
    players = await fetchAllImportPlayers(auth.supabase);
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Failed to load players.",
    };
  }

  const dryRun = buildAavImportDryRun({
    rows: parsed.data,
    players,
    minimumSalaryCents: settings.minimum_salary_cents,
  });

  if (!dryRun.canConfirm) {
    return {
      error: `Fix ${dryRun.blockedCount} blocked row(s) before confirming.`,
    };
  }

  // Deduplicate by player: last ready row wins.
  const byPlayer = new Map<string, number>();
  for (const row of dryRun.rows) {
    if (!row.ready || !row.playerId || row.valueCents == null) continue;
    byPlayer.set(row.playerId, row.valueCents);
  }

  const { data: upload, error: uploadError } = await auth.supabase
    .from("aav_uploads")
    .insert({
      season: season.data,
      uploaded_by: auth.profile.id,
      file_name: args.fileName ?? null,
      row_count: byPlayer.size,
      notes: reason.data,
    })
    .select("*")
    .single();

  if (uploadError || !upload) {
    return { error: uploadError?.message ?? "Failed to create AAV upload." };
  }

  const values = [...byPlayer.entries()].map(([player_id, value_cents]) => ({
    season: season.data,
    player_id,
    value_cents,
    upload_id: upload.id,
  }));

  const { error: valuesError } = await auth.supabase
    .from("aav_values")
    .insert(values);

  if (valuesError) {
    await auth.supabase.from("aav_uploads").delete().eq("id", upload.id);
    return { error: valuesError.message };
  }

  await writeAuditLog({
    actor: auth.profile,
    action: "upload_aav",
    entityType: "aav_upload",
    entityId: upload.id,
    beforeValue: null,
    afterValue: {
      season: season.data,
      row_count: values.length,
      file_name: args.fileName ?? null,
    } as Json,
    reason: reason.data,
  });

  // Notify owners who already have pending expiring decisions.
  const { data: pending } = await auth.supabase
    .from("contracts")
    .select("team_id")
    .eq("status", "pending_expiring");
  const pendingTeamIds = [
    ...new Set((pending ?? []).map((c) => c.team_id)),
  ];
  if (pendingTeamIds.length) {
    const { deliverNotifications, listOwnerIdsForTeams } = await import(
      "@/lib/notifications"
    );
    const owners = await listOwnerIdsForTeams(pendingTeamIds);
    if (owners.length) {
      await deliverNotifications(
        owners.map((o) => ({
          userId: o.id,
          kind: "expiring_aav_ready" as const,
          title: "AAV values ready for expiring contracts",
          body: `FantasyPros AAV for ${season.data} is uploaded. Review re-sign / release choices before August 15.`,
          href: "/expiring",
          payload: {
            season: season.data,
            upload_id: upload.id,
          },
        })),
      );
    }
  }

  revalidatePath("/commissioner/aav");
  revalidatePath("/expiring");
  revalidatePath("/more");

  return {
    success: `Stored ${values.length} AAV values for season ${season.data}.`,
    uploadId: upload.id,
    rowCount: values.length,
  };
}
