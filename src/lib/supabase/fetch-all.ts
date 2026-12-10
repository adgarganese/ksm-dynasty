import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database, Player } from "@/lib/supabase/types";

/** PostgREST / Supabase JS default max rows per request. */
export const SUPABASE_PAGE_SIZE = 1000;

type PageResult<T> = {
  data: T[] | null;
  error: { message: string } | null;
};

/**
 * Page a PostgREST query with `.range()` until a short page.
 * Avoids the default 1000-row cap truncating full-table loads.
 */
export async function fetchAll<T>(
  fetchPage: (from: number, to: number) => PromiseLike<PageResult<T>>,
): Promise<T[]> {
  const rows: T[] = [];
  let from = 0;

  for (;;) {
    const to = from + SUPABASE_PAGE_SIZE - 1;
    const { data, error } = await fetchPage(from, to);
    if (error) throw new Error(error.message);

    const page = data ?? [];
    rows.push(...page);
    if (page.length < SUPABASE_PAGE_SIZE) break;
    from += SUPABASE_PAGE_SIZE;
  }

  return rows;
}

export type ImportPlayerRow = Pick<
  Player,
  "id" | "full_name" | "position" | "nfl_team" | "search_name"
>;

/**
 * Load every `players` row used for name matching imports.
 * Pages with `.range()` until a short page (avoids the default 1000-row cap).
 */
export async function fetchAllImportPlayers(
  supabase: SupabaseClient<Database>,
): Promise<ImportPlayerRow[]> {
  return fetchAll((from, to) =>
    supabase
      .from("players")
      .select("id, full_name, position, nfl_team, search_name")
      .order("id", { ascending: true })
      .range(from, to),
  );
}

export type BrowserPlayerRow = Pick<
  Player,
  "id" | "full_name" | "position" | "nfl_team" | "status"
>;

/** Full player catalog for the league Players search page. */
export async function fetchAllBrowserPlayers(
  supabase: SupabaseClient<Database>,
): Promise<BrowserPlayerRow[]> {
  return fetchAll((from, to) =>
    supabase
      .from("players")
      .select("id, full_name, position, nfl_team, status")
      .order("full_name", { ascending: true })
      .range(from, to),
  );
}

export type AavValueRow = {
  player_id: string;
  value_cents: number;
};

/** All AAV rows for a season (can exceed PostgREST's default page size). */
export async function fetchAllAavForSeason(
  supabase: SupabaseClient<Database>,
  season: number,
): Promise<AavValueRow[]> {
  return fetchAll((from, to) =>
    supabase
      .from("aav_values")
      .select("player_id, value_cents")
      .eq("season", season)
      .order("player_id", { ascending: true })
      .range(from, to),
  );
}
