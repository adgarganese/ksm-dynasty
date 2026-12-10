import { capSettingsFromRow } from "@/lib/league/settings";
import { teamCapSnapshot, type ContractInput, type DeadCapEntry } from "@/lib/rules";
import {
  deliverNotifications,
  listCommissionerIds,
  listOwnerIdsForTeams,
  violationTypeLabel,
  type NotifyDraft,
} from "@/lib/notifications";
import { createAdminClient } from "@/lib/supabase/admin";
import type { CapSettings } from "@/lib/rules/types";
import type { Json, ViolationType } from "@/lib/supabase/types";

/**
 * Recompute cap / roster violations for all teams.
 * Opens/resolves rows once, then emails + in-app notifies (once per transition).
 */
export async function recomputeViolations(args: {
  teamIds: string[];
  season: number;
  settings: CapSettings;
  teamNames?: Map<string, string>;
}): Promise<{ opened: number; resolved: number; notified: number }> {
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

  const openedEvents: Array<{
    id: string;
    teamId: string;
    type: ViolationType;
  }> = [];
  const resolvedEvents: Array<{
    id: string;
    teamId: string;
    type: ViolationType;
  }> = [];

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
        const { data: inserted, error: insertError } = await admin
          .from("violations")
          .insert({
            team_id: teamId,
            season: args.season,
            type,
            status: "open",
            details: desired[type] ?? null,
            last_notified_at: new Date().toISOString(),
          })
          .select("id")
          .single();
        if (insertError || !inserted) throw new Error(insertError?.message);
        opened += 1;
        openedEvents.push({ id: inserted.id, teamId, type });
      }
    }

    for (const [type, row] of openByType) {
      if (!desired[type]) {
        const { error: resolveError } = await admin
          .from("violations")
          .update({
            status: "resolved",
            resolved_at: new Date().toISOString(),
            last_notified_at: new Date().toISOString(),
          })
          .eq("id", row.id);
        if (resolveError) throw new Error(resolveError.message);
        resolved += 1;
        resolvedEvents.push({ id: row.id, teamId, type });
      }
    }
  }

  const notified = await notifyViolationTransitions({
    season: args.season,
    teamNames: args.teamNames,
    opened: openedEvents,
    resolved: resolvedEvents,
  });

  return { opened, resolved, notified };
}

async function notifyViolationTransitions(args: {
  season: number;
  teamNames?: Map<string, string>;
  opened: Array<{ id: string; teamId: string; type: ViolationType }>;
  resolved: Array<{ id: string; teamId: string; type: ViolationType }>;
}): Promise<number> {
  if (!args.opened.length && !args.resolved.length) return 0;

  const teamIds = [
    ...new Set([
      ...args.opened.map((e) => e.teamId),
      ...args.resolved.map((e) => e.teamId),
    ]),
  ];

  const [owners, commissionerIds] = await Promise.all([
    listOwnerIdsForTeams(teamIds),
    listCommissionerIds(),
  ]);

  const drafts: NotifyDraft[] = [];

  for (const event of args.opened) {
    const teamName =
      args.teamNames?.get(event.teamId) ?? "A team";
    const label = violationTypeLabel(event.type);
    const title = `Violation: ${teamName} is ${label}`;
    const body = `${teamName} went ${label} for the ${args.season} season. Cap enforcement is handled by the commissioner — this site only reports.`;
    const href = `/teams/${event.teamId}`;
    const payload = {
      violation_id: event.id,
      team_id: event.teamId,
      type: event.type,
      season: args.season,
    } as Json;

    const recipientIds = new Set<string>(commissionerIds);
    for (const owner of owners) {
      if (owner.team_id === event.teamId) recipientIds.add(owner.id);
    }

    for (const userId of recipientIds) {
      drafts.push({
        userId,
        kind: "violation_opened",
        title,
        body,
        href,
        payload,
      });
    }
  }

  for (const event of args.resolved) {
    const teamName =
      args.teamNames?.get(event.teamId) ?? "A team";
    const label = violationTypeLabel(event.type);
    const title = `Resolved: ${teamName} is no longer ${label}`;
    const body = `${teamName} cleared the ${label} violation for ${args.season}.`;
    const href = `/teams/${event.teamId}`;
    const payload = {
      violation_id: event.id,
      team_id: event.teamId,
      type: event.type,
      season: args.season,
    } as Json;

    const recipientIds = new Set<string>(commissionerIds);
    for (const owner of owners) {
      if (owner.team_id === event.teamId) recipientIds.add(owner.id);
    }

    for (const userId of recipientIds) {
      drafts.push({
        userId,
        kind: "violation_resolved",
        title,
        body,
        href,
        payload,
      });
    }
  }

  const result = await deliverNotifications(drafts);
  return result.created;
}

/** Load teams + settings and recompute (used after commissioner contract edits). */
export async function recomputeViolationsForCurrentSeason(): Promise<{
  opened: number;
  resolved: number;
  notified: number;
}> {
  const admin = createAdminClient();
  const [{ data: settings }, { data: season }, { data: teams }] =
    await Promise.all([
      admin.from("league_settings").select("*").limit(1).maybeSingle(),
      admin.from("seasons").select("*").eq("is_current", true).maybeSingle(),
      admin.from("teams").select("id, name"),
    ]);

  if (!teams?.length) {
    return { opened: 0, resolved: 0, notified: 0 };
  }

  const seasonYear = season?.season ?? new Date().getFullYear();
  const teamNames = new Map((teams ?? []).map((t) => [t.id, t.name]));

  return recomputeViolations({
    teamIds: teams.map((t) => t.id),
    season: seasonYear,
    settings: capSettingsFromRow(settings),
    teamNames,
  });
}
