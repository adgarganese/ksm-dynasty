import type { SleeperRoster, SleeperUser } from "@/lib/sleeper/types";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Team } from "@/lib/supabase/types";

function teamNameFor(user: SleeperUser | undefined, rosterId: number) {
  if (!user) return `Team ${rosterId}`;
  return (
    user.metadata?.team_name?.trim() ||
    user.display_name?.trim() ||
    user.username?.trim() ||
    `Team ${rosterId}`
  );
}

/**
 * Upsert teams from Sleeper users + rosters.
 * Matches existing rows by sleeper_roster_id or sleeper_owner_id.
 */
export async function upsertTeamsFromSleeper(args: {
  users: SleeperUser[];
  rosters: SleeperRoster[];
}): Promise<{ teams: Team[]; upserted: number }> {
  const admin = createAdminClient();
  const usersById = new Map(args.users.map((u) => [u.user_id, u]));

  const { data: existing, error } = await admin.from("teams").select("*");
  if (error) throw new Error(error.message);

  const byRosterId = new Map<number, Team>();
  const byOwnerId = new Map<string, Team>();
  for (const team of existing ?? []) {
    if (team.sleeper_roster_id != null) {
      byRosterId.set(team.sleeper_roster_id, team);
    }
    if (team.sleeper_owner_id) {
      byOwnerId.set(team.sleeper_owner_id, team);
    }
  }

  const result: Team[] = [];
  let upserted = 0;

  for (const roster of args.rosters) {
    const user = roster.owner_id
      ? usersById.get(roster.owner_id)
      : undefined;
    const name = teamNameFor(user, roster.roster_id);
    const avatar = user?.avatar ?? null;
    const username = user?.username?.toLowerCase() ?? null;
    const ownerId = roster.owner_id;

    const matched =
      byRosterId.get(roster.roster_id) ??
      (ownerId ? byOwnerId.get(ownerId) : undefined);

    if (matched) {
      const { data: updated, error: updateError } = await admin
        .from("teams")
        .update({
          sleeper_roster_id: roster.roster_id,
          sleeper_owner_id: ownerId,
          sleeper_username: username,
          name,
          avatar,
        })
        .eq("id", matched.id)
        .select("*")
        .single();
      if (updateError || !updated) {
        throw new Error(updateError?.message ?? "Failed to update team");
      }
      result.push(updated);
      upserted += 1;
    } else {
      const { data: created, error: insertError } = await admin
        .from("teams")
        .insert({
          sleeper_roster_id: roster.roster_id,
          sleeper_owner_id: ownerId,
          sleeper_username: username,
          name,
          avatar,
        })
        .select("*")
        .single();
      if (insertError || !created) {
        throw new Error(insertError?.message ?? "Failed to insert team");
      }
      result.push(created);
      upserted += 1;
    }
  }

  return { teams: result, upserted };
}

export function rosterIdToTeamId(
  teams: Array<Pick<Team, "id" | "sleeper_roster_id">>,
): Map<number, string> {
  const map = new Map<number, string>();
  for (const team of teams) {
    if (team.sleeper_roster_id != null) {
      map.set(team.sleeper_roster_id, team.id);
    }
  }
  return map;
}

export type RosterPresence = {
  teamId: string;
  rosterId: number;
  activePlayerIds: Set<string>;
  irPlayerIds: Set<string>;
  /** Taxi players count for presence only (not roster limits). */
  taxiPlayerIds: Set<string>;
  allOnRoster: Set<string>;
};

export function buildRosterPresence(
  rosters: SleeperRoster[],
  rosterToTeam: Map<number, string>,
): RosterPresence[] {
  return rosters
    .map((roster) => {
      const teamId = rosterToTeam.get(roster.roster_id);
      if (!teamId) return null;
      const ir = new Set(roster.reserve ?? []);
      const taxi = new Set(roster.taxi ?? []);
      const allPlayers = new Set(roster.players ?? []);
      // Active = on players list but not IR (taxi may appear in players too).
      const active = new Set<string>();
      for (const id of allPlayers) {
        if (!ir.has(id)) active.add(id);
      }
      const allOnRoster = new Set<string>([...allPlayers, ...ir, ...taxi]);
      return {
        teamId,
        rosterId: roster.roster_id,
        activePlayerIds: active,
        irPlayerIds: ir,
        taxiPlayerIds: taxi,
        allOnRoster,
      };
    })
    .filter((r): r is RosterPresence => r != null);
}
