import {
  normalizePlayerSearchName,
  sleeperFullName,
} from "@/lib/sleeper/normalize";
import { fetchNflPlayers } from "@/lib/sleeper/api";
import type { PlayerPosition } from "@/lib/supabase/types";
import { createAdminClient } from "@/lib/supabase/admin";

const TRACKED_POSITIONS = new Set(["QB", "RB", "WR", "TE"]);

function toPosition(value: string | null | undefined): PlayerPosition | null {
  if (!value) return null;
  const upper = value.toUpperCase();
  return TRACKED_POSITIONS.has(upper) ? (upper as PlayerPosition) : null;
}

export async function refreshPlayerDatabase(): Promise<number> {
  // Prefer filtered pulls (much smaller) for QB/RB/WR/TE; fall back to full map.
  const byId = new Map<
    string,
    {
      id: string;
      full_name: string;
      position: PlayerPosition | null;
      nfl_team: string | null;
      status: string | null;
      age: number | null;
      years_exp: number | null;
      search_name: string | null;
    }
  >();

  for (const position of ["QB", "RB", "WR", "TE"] as const) {
    const chunk = await fetchNflPlayers({ position });
    for (const [id, player] of Object.entries(chunk)) {
      const pos = toPosition(player.position) ?? position;
      if (!TRACKED_POSITIONS.has(pos)) continue;
      const fullName = sleeperFullName(player);
      if (!fullName) continue;
      byId.set(id, {
        id,
        full_name: fullName,
        position: pos,
        nfl_team: player.team ?? null,
        status: player.status ?? null,
        age: player.age ?? null,
        years_exp: player.years_exp ?? null,
        search_name: normalizePlayerSearchName(
          player.search_full_name || fullName,
        ),
      });
    }
  }

  const rows = [...byId.values()];
  if (rows.length === 0) return 0;

  const admin = createAdminClient();
  const chunkSize = 500;
  let upserted = 0;

  for (let i = 0; i < rows.length; i += chunkSize) {
    const slice = rows.slice(i, i + chunkSize);
    const { error } = await admin.from("players").upsert(slice, {
      onConflict: "id",
    });
    if (error) throw new Error(`Player upsert failed: ${error.message}`);
    upserted += slice.length;
  }

  return upserted;
}

/** Ensure stub player rows exist so contracts can reference them. */
export async function ensurePlayersExist(
  playerIds: string[],
): Promise<number> {
  const unique = [...new Set(playerIds.filter(Boolean))];
  if (unique.length === 0) return 0;

  const admin = createAdminClient();
  const { data: existing, error } = await admin
    .from("players")
    .select("id")
    .in("id", unique);

  if (error) throw new Error(error.message);

  const have = new Set((existing ?? []).map((p) => p.id));
  const missing = unique.filter((id) => !have.has(id));
  if (missing.length === 0) return 0;

  const stubs = missing.map((id) => ({
    id,
    full_name: `Player ${id}`,
    position: null,
    nfl_team: null,
    status: null,
    age: null,
    years_exp: null,
    search_name: normalizePlayerSearchName(`player${id}`),
  }));

  const { error: insertError } = await admin.from("players").upsert(stubs, {
    onConflict: "id",
  });
  if (insertError) {
    throw new Error(`Player stub upsert failed: ${insertError.message}`);
  }
  return stubs.length;
}
