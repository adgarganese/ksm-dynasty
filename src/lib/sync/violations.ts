import { teamCapSnapshot, type ContractInput, type DeadCapEntry } from "@/lib/rules";
import { createAdminClient } from "@/lib/supabase/admin";
import type { CapSettings } from "@/lib/rules/types";
import type { Json, ViolationType } from "@/lib/supabase/types";

/**
 * Recompute cap / roster violations for all teams.
 * Email notifications are Phase 9 — this only writes violation rows.
 */
export async function recomputeViolations(args: {
  teamIds: string[];
  season: number;
  settings: CapSettings;
}): Promise<{ opened: number; resolved: number }> {
  const admin = createAdminClient();

  const { data: contracts, error: cErr } = await admin
    .from("contracts")
    .select("*")
    .in("status", ["active", "pending_expiring"]);
  if (cErr) throw new Error(cErr.message);

  const { data: deadCap, error: dErr } = await admin
    .from("dead_cap")
    .select("*")
    .eq("season", args.season);
  if (dErr) throw new Error(dErr.message);

  const contractInputs: ContractInput[] = (contracts ?? []).map((c) => ({
    id: c.id,
    teamId: c.team_id,
    playerId: c.player_id,
    salaryCents: c.salary_cents,
    firstSeason: c.first_season,
    lastSeason: c.last_season,
    acquisitionType: c.acquisition_type,
    status: c.status,
    onIr: c.on_ir,
    sourceTransactionId: c.source_transaction_id,
  }));

  const deadInputs: DeadCapEntry[] = (deadCap ?? []).map((d) => ({
    id: d.id,
    teamId: d.team_id,
    season: d.season,
    amountCents: d.amount_cents,
    playerId: d.player_id,
    contractId: d.contract_id,
    reason: d.reason,
  }));

  let opened = 0;
  let resolved = 0;

  for (const teamId of args.teamIds) {
    const snap = teamCapSnapshot({
      teamId,
      season: args.season,
      contracts: contractInputs,
      deadCap: deadInputs,
      settings: args.settings,
    });

    const desired: Partial<Record<ViolationType, Json>> = {};
    if (snap.overCap) {
      desired.over_cap = {
        cap_used_cents: snap.capUsedCents,
        cap_space_cents: snap.capSpaceCents,
      };
    }
    if (snap.overRoster) {
      desired.over_roster = {
        active_count: snap.activeCount,
        max: args.settings.maxActiveRoster,
      };
    }
    if (snap.overIr) {
      desired.over_ir = {
        ir_count: snap.irCount,
        max: args.settings.maxIr,
      };
    }

    const { data: openRows, error } = await admin
      .from("violations")
      .select("*")
      .eq("team_id", teamId)
      .eq("season", args.season)
      .eq("status", "open");
    if (error) throw new Error(error.message);

    const openByType = new Map((openRows ?? []).map((v) => [v.type, v]));

    for (const type of Object.keys(desired) as ViolationType[]) {
      if (!openByType.has(type)) {
        const { error: insertError } = await admin.from("violations").insert({
          team_id: teamId,
          season: args.season,
          type,
          status: "open",
          details: desired[type] ?? null,
        });
        if (insertError) throw new Error(insertError.message);
        opened += 1;
      }
    }

    for (const [type, row] of openByType) {
      if (!desired[type]) {
        const { error: resolveError } = await admin
          .from("violations")
          .update({
            status: "resolved",
            resolved_at: new Date().toISOString(),
          })
          .eq("id", row.id);
        if (resolveError) throw new Error(resolveError.message);
        resolved += 1;
      }
    }
  }

  return { opened, resolved };
}
