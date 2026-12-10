import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database, Player } from "@/lib/supabase/types";

/** PostgREST / Supabase JS default max rows per request. */
export const SUPABASE_PAGE_SIZE = 1000;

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
  const rows: ImportPlayerRow[] = [];
  let from = 0;

  for (;;) {
    const to = from + SUPABASE_PAGE_SIZE - 1;
    const { data, error } = await supabase
      .from("players")
      .select("id, full_name, position, nfl_team, search_name")
      .order("id", { ascending: true })
      .range(from, to);

    if (error) throw new Error(error.message);

    const page = data ?? [];
    rows.push(...page);
    if (page.length < SUPABASE_PAGE_SIZE) break;
    from += SUPABASE_PAGE_SIZE;
  }

  return rows;
}
