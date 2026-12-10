import { createAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/lib/supabase/types";
import type { RosterPresence } from "@/lib/sync/teams";

export type DiscrepancyDraft = {
  teamId: string | null;
  playerId: string | null;
  kind: "sleeper_without_contract" | "contract_without_roster";
  suggestedFix: string;
  details: Json;
};

/**
 * Pure reconcile: Sleeper roster presence vs active contracts.
 * Taxi counts for presence only (no taxi squad in league rules).
 */
export function findRosterDiscrepancies(args: {
  presence: RosterPresence[];
  activeContracts: Array<{
    id: string;
    teamId: string;
    playerId: string;
    onIr: boolean;
  }>;
}): DiscrepancyDraft[] {
  const byTeamPlayer = new Map<string, { id: string; onIr: boolean }>();
  for (const c of args.activeContracts) {
    byTeamPlayer.set(`${c.teamId}:${c.playerId}`, {
      id: c.id,
      onIr: c.onIr,
    });
  }

  const out: DiscrepancyDraft[] = [];

  for (const roster of args.presence) {
    for (const playerId of roster.allOnRoster) {
      if (!byTeamPlayer.has(`${roster.teamId}:${playerId}`)) {
        out.push({
          teamId: roster.teamId,
          playerId,
          kind: "sleeper_without_contract",
          suggestedFix:
            "Create or import a contract for this rostered player (or wait for baseline import).",
          details: {
            sleeper_roster_id: roster.rosterId,
            on_ir: roster.irPlayerIds.has(playerId),
            on_taxi: roster.taxiPlayerIds.has(playerId),
          },
        });
      }
    }
  }

  const onAnyRoster = new Set<string>();
  for (const roster of args.presence) {
    for (const playerId of roster.allOnRoster) {
      onAnyRoster.add(`${roster.teamId}:${playerId}`);
    }
  }

  for (const c of args.activeContracts) {
    if (!onAnyRoster.has(`${c.teamId}:${c.playerId}`)) {
      out.push({
        teamId: c.teamId,
        playerId: c.playerId,
        kind: "contract_without_roster",
        suggestedFix:
          "Release the contract or verify the player was not dropped in Sleeper.",
        details: { contract_id: c.id },
      });
    }
  }

  return out;
}

export async function updateIrFlags(
  presence: RosterPresence[],
): Promise<number> {
  const admin = createAdminClient();
  let updated = 0;

  for (const roster of presence) {
    const { data: contracts, error } = await admin
      .from("contracts")
      .select("id, player_id, on_ir")
      .eq("team_id", roster.teamId)
      .eq("status", "active");
    if (error) throw new Error(error.message);

    for (const contract of contracts ?? []) {
      const shouldIr = roster.irPlayerIds.has(contract.player_id);
      if (contract.on_ir !== shouldIr) {
        const { error: updateError } = await admin
          .from("contracts")
          .update({ on_ir: shouldIr })
          .eq("id", contract.id);
        if (updateError) throw new Error(updateError.message);
        updated += 1;
      }
    }
  }

  return updated;
}

export async function persistDiscrepancies(
  drafts: DiscrepancyDraft[],
): Promise<{ created: number; open: number }> {
  const admin = createAdminClient();

  // Resolve open auto-discrepancies that no longer apply, then insert new ones.
  const { data: openRows, error } = await admin
    .from("discrepancies")
    .select("id, team_id, player_id, kind")
    .eq("status", "open")
    .in("kind", ["sleeper_without_contract", "contract_without_roster"]);
  if (error) throw new Error(error.message);

  const wanted = new Set(
    drafts.map((d) => `${d.kind}|${d.teamId ?? ""}|${d.playerId ?? ""}`),
  );

  for (const row of openRows ?? []) {
    const key = `${row.kind}|${row.team_id ?? ""}|${row.player_id ?? ""}`;
    if (!wanted.has(key)) {
      await admin
        .from("discrepancies")
        .update({
          status: "resolved",
          resolved_at: new Date().toISOString(),
        })
        .eq("id", row.id);
    }
  }

  const existingKeys = new Set(
    (openRows ?? [])
      .filter((row) =>
        wanted.has(`${row.kind}|${row.team_id ?? ""}|${row.player_id ?? ""}`),
      )
      .map((row) => `${row.kind}|${row.team_id ?? ""}|${row.player_id ?? ""}`),
  );

  let created = 0;
  for (const draft of drafts) {
    const key = `${draft.kind}|${draft.teamId ?? ""}|${draft.playerId ?? ""}`;
    if (existingKeys.has(key)) continue;
    const { error: insertError } = await admin.from("discrepancies").insert({
      team_id: draft.teamId,
      player_id: draft.playerId,
      status: "open",
      kind: draft.kind,
      suggested_fix: draft.suggestedFix,
      details: draft.details,
    });
    if (insertError) throw new Error(insertError.message);
    created += 1;
  }

  const { count } = await admin
    .from("discrepancies")
    .select("id", { count: "exact", head: true })
    .eq("status", "open");

  return { created, open: count ?? 0 };
}
