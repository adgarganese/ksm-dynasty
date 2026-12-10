import { describe, expect, it, vi } from "vitest";

import {
  fetchAll,
  fetchAllAavForSeason,
  fetchAllBrowserPlayers,
  fetchAllImportPlayers,
  SUPABASE_PAGE_SIZE,
} from "./fetch-all";

function makePage(from: number, count: number) {
  return Array.from({ length: count }, (_, i) => ({
    id: String(from + i),
    full_name: `Player ${from + i}`,
    position: "WR",
    nfl_team: "BUF",
    search_name: `player${from + i}`,
    status: "Active",
  }));
}

describe("fetchAll", () => {
  it("pages until a short page and concatenates all rows", async () => {
    const ranges: Array<[number, number]> = [];
    const rows = await fetchAll(async (from, to) => {
      ranges.push([from, to]);
      if (from === 0) {
        return { data: makePage(0, SUPABASE_PAGE_SIZE), error: null };
      }
      if (from === SUPABASE_PAGE_SIZE) {
        return {
          data: makePage(SUPABASE_PAGE_SIZE, SUPABASE_PAGE_SIZE),
          error: null,
        };
      }
      return { data: makePage(from, 160), error: null };
    });

    expect(ranges).toEqual([
      [0, SUPABASE_PAGE_SIZE - 1],
      [SUPABASE_PAGE_SIZE, SUPABASE_PAGE_SIZE * 2 - 1],
      [SUPABASE_PAGE_SIZE * 2, SUPABASE_PAGE_SIZE * 3 - 1],
    ]);
    expect(rows).toHaveLength(SUPABASE_PAGE_SIZE * 2 + 160);
    expect(rows[0]?.id).toBe("0");
    expect(rows.at(-1)?.id).toBe(String(SUPABASE_PAGE_SIZE * 2 + 159));
  });

  it("stops after a single short first page", async () => {
    const fetchPage = vi.fn(async () => ({
      data: makePage(0, 42),
      error: null,
    }));

    const rows = await fetchAll(fetchPage);

    expect(fetchPage).toHaveBeenCalledTimes(1);
    expect(rows).toHaveLength(42);
  });

  it("throws when a page returns an error", async () => {
    await expect(
      fetchAll(async () => ({ data: null, error: { message: "boom" } })),
    ).rejects.toThrow("boom");
  });
});

describe("fetchAllImportPlayers", () => {
  it("pages until a short page and concatenates all rows", async () => {
    const ranges: Array<[number, number]> = [];
    const supabase = {
      from: () => ({
        select: () => ({
          order: () => ({
            range: async (from: number, to: number) => {
              ranges.push([from, to]);
              if (from === 0) {
                return { data: makePage(0, SUPABASE_PAGE_SIZE), error: null };
              }
              if (from === SUPABASE_PAGE_SIZE) {
                return {
                  data: makePage(SUPABASE_PAGE_SIZE, SUPABASE_PAGE_SIZE),
                  error: null,
                };
              }
              return { data: makePage(from, 160), error: null };
            },
          }),
        }),
      }),
    };

    const players = await fetchAllImportPlayers(supabase as never);

    expect(ranges).toEqual([
      [0, SUPABASE_PAGE_SIZE - 1],
      [SUPABASE_PAGE_SIZE, SUPABASE_PAGE_SIZE * 2 - 1],
      [SUPABASE_PAGE_SIZE * 2, SUPABASE_PAGE_SIZE * 3 - 1],
    ]);
    expect(players).toHaveLength(SUPABASE_PAGE_SIZE * 2 + 160);
    expect(players[0]?.id).toBe("0");
    expect(players.at(-1)?.id).toBe(String(SUPABASE_PAGE_SIZE * 2 + 159));
  });

  it("stops after a single short first page", async () => {
    const range = vi.fn(async () => ({
      data: makePage(0, 42),
      error: null,
    }));
    const supabase = {
      from: () => ({
        select: () => ({
          order: () => ({ range }),
        }),
      }),
    };

    const players = await fetchAllImportPlayers(supabase as never);

    expect(range).toHaveBeenCalledTimes(1);
    expect(players).toHaveLength(42);
  });

  it("throws when supabase returns an error", async () => {
    const supabase = {
      from: () => ({
        select: () => ({
          order: () => ({
            range: async () => ({ data: null, error: { message: "boom" } }),
          }),
        }),
      }),
    };

    await expect(fetchAllImportPlayers(supabase as never)).rejects.toThrow(
      "boom",
    );
  });
});

describe("fetchAllBrowserPlayers", () => {
  it("orders by full_name and pages past the default cap", async () => {
    const orders: string[] = [];
    const ranges: Array<[number, number]> = [];
    const supabase = {
      from: () => ({
        select: () => ({
          order: (column: string) => {
            orders.push(column);
            return {
              range: async (from: number, to: number) => {
                ranges.push([from, to]);
                if (from === 0) {
                  return { data: makePage(0, SUPABASE_PAGE_SIZE), error: null };
                }
                return { data: makePage(from, 160), error: null };
              },
            };
          },
        }),
      }),
    };

    const players = await fetchAllBrowserPlayers(supabase as never);

    expect(orders).toEqual(["full_name", "full_name"]);
    expect(ranges).toEqual([
      [0, SUPABASE_PAGE_SIZE - 1],
      [SUPABASE_PAGE_SIZE, SUPABASE_PAGE_SIZE * 2 - 1],
    ]);
    expect(players).toHaveLength(SUPABASE_PAGE_SIZE + 160);
  });
});

describe("fetchAllAavForSeason", () => {
  it("filters by season and pages all rows", async () => {
    const seasons: number[] = [];
    const ranges: Array<[number, number]> = [];
    const supabase = {
      from: () => ({
        select: () => ({
          eq: (_col: string, season: number) => {
            seasons.push(season);
            return {
              order: () => ({
                range: async (from: number, to: number) => {
                  ranges.push([from, to]);
                  if (from === 0) {
                    return {
                      data: Array.from({ length: SUPABASE_PAGE_SIZE }, (_, i) => ({
                        player_id: String(i),
                        value_cents: 100,
                      })),
                      error: null,
                    };
                  }
                  return {
                    data: [{ player_id: "extra", value_cents: 200 }],
                    error: null,
                  };
                },
              }),
            };
          },
        }),
      }),
    };

    const rows = await fetchAllAavForSeason(supabase as never, 2026);

    expect(seasons).toEqual([2026, 2026]);
    expect(ranges).toHaveLength(2);
    expect(rows).toHaveLength(SUPABASE_PAGE_SIZE + 1);
  });
});
