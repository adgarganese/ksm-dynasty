import { describe, expect, it } from "vitest";

import type { LeagueSettings } from "@/lib/supabase/types";

import { buildRulesDocument, LEAGUE_STARTING_LINEUP } from "./rules-copy";

function settings(partial: Partial<LeagueSettings> = {}): LeagueSettings {
  return {
    id: "settings-1",
    league_name: "Test Dynasty",
    sleeper_league_id: null,
    team_count: 12,
    scoring: "PPR",
    roster_size: 28,
    ir_spots: 6,
    salary_cap_cents: 35_000,
    contract_length_seasons: 3,
    minimum_salary_cents: 100,
    dead_cap_threshold_cents: 1_000,
    dead_cap_percentage: 50,
    dead_cap_acquisition_types: ["free_agent"],
    expiring_decision_month: 8,
    expiring_decision_day: 15,
    draft_pick_window_seasons: 3,
    rookie_draft_rounds: 5,
    league_timezone: "America/New_York",
    baseline_timestamp: null,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    ...partial,
  };
}

describe("buildRulesDocument", () => {
  it("uses live settings values in plain-English copy", () => {
    const doc = buildRulesDocument(
      settings({
        league_name: "Emerald Cap League",
        salary_cap_cents: 40_000,
        dead_cap_percentage: 40,
        expiring_decision_month: 7,
        expiring_decision_day: 1,
        roster_size: 30,
      }),
    );

    expect(doc.leagueName).toBe("Emerald Cap League");
    expect(doc.sections.map((s) => s.id)).toEqual([
      "overview",
      "salary-cap",
      "contracts",
      "dead-cap",
      "rookie-scale",
      "expiring",
      "trades",
      "compliance",
    ]);

    const joined = doc.sections
      .flatMap((s) => [...s.paragraphs, ...(s.bullets ?? [])])
      .join("\n");

    expect(joined).toContain("$400");
    expect(joined).toContain("40%");
    expect(joined).toContain("July 1");
    expect(joined).toContain("30");
    expect(joined).toContain(LEAGUE_STARTING_LINEUP);
    expect(joined).toContain("free agent");
  });

  it("falls back to brief defaults when settings are missing", () => {
    const doc = buildRulesDocument(null);
    expect(doc.leagueName).toBe("Kon Su Ming Dynasty");
    const joined = doc.sections.flatMap((s) => s.paragraphs).join("\n");
    expect(joined).toContain("$350");
    expect(joined).toContain("August 15");
  });
});
