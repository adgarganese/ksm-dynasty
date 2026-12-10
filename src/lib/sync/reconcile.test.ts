import { describe, expect, it } from "vitest";

import { findRosterDiscrepancies } from "@/lib/sync/reconcile";
import type { RosterPresence } from "@/lib/sync/teams";
import { formatSyncedAgo } from "@/lib/sync/last-synced";
import { authorizeCronRequest } from "@/lib/sync/auth";

describe("findRosterDiscrepancies", () => {
  const presence: RosterPresence[] = [
    {
      teamId: "team-a",
      rosterId: 1,
      activePlayerIds: new Set(["p1", "p2"]),
      irPlayerIds: new Set(["p3"]),
      taxiPlayerIds: new Set(["p4"]),
      allOnRoster: new Set(["p1", "p2", "p3", "p4"]),
    },
  ];

  it("flags Sleeper players without contracts (including taxi for presence)", () => {
    const drafts = findRosterDiscrepancies({
      presence,
      activeContracts: [
        { id: "c1", teamId: "team-a", playerId: "p1", onIr: false },
      ],
    });

    const kinds = drafts.map((d) => `${d.kind}:${d.playerId}`).sort();
    expect(kinds).toEqual([
      "sleeper_without_contract:p2",
      "sleeper_without_contract:p3",
      "sleeper_without_contract:p4",
    ]);
  });

  it("flags active contracts missing from Sleeper roster", () => {
    const drafts = findRosterDiscrepancies({
      presence,
      activeContracts: [
        { id: "c1", teamId: "team-a", playerId: "p1", onIr: false },
        { id: "c2", teamId: "team-a", playerId: "p2", onIr: false },
        { id: "c3", teamId: "team-a", playerId: "p3", onIr: true },
        { id: "c4", teamId: "team-a", playerId: "p4", onIr: false },
        { id: "c5", teamId: "team-a", playerId: "ghost", onIr: false },
      ],
    });

    expect(drafts.filter((d) => d.kind === "contract_without_roster")).toEqual([
      expect.objectContaining({
        playerId: "ghost",
        kind: "contract_without_roster",
      }),
    ]);
  });
});

describe("formatSyncedAgo", () => {
  it("formats minute and hour labels", () => {
    const now = new Date("2026-12-10T12:00:00.000Z");
    expect(formatSyncedAgo(null, now)).toBe("Never synced");
    expect(
      formatSyncedAgo("2026-12-10T11:59:30.000Z", now),
    ).toBe("Synced just now");
    expect(
      formatSyncedAgo("2026-12-10T11:45:00.000Z", now),
    ).toBe("Synced 15 minutes ago");
    expect(
      formatSyncedAgo("2026-12-10T10:00:00.000Z", now),
    ).toBe("Synced 2 hours ago");
  });
});

describe("authorizeCronRequest", () => {
  it("accepts bearer and x-cron-secret when CRON_SECRET is set", () => {
    const previous = process.env.CRON_SECRET;
    process.env.CRON_SECRET = "test-secret-value";

    const bearer = new Request("http://localhost/api/cron/sync", {
      headers: { Authorization: "Bearer test-secret-value" },
    });
    const header = new Request("http://localhost/api/cron/sync", {
      headers: { "x-cron-secret": "test-secret-value" },
    });
    const bad = new Request("http://localhost/api/cron/sync", {
      headers: { Authorization: "Bearer nope" },
    });

    expect(authorizeCronRequest(bearer)).toBe(true);
    expect(authorizeCronRequest(header)).toBe(true);
    expect(authorizeCronRequest(bad)).toBe(false);

    if (previous == null) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = previous;
  });
});
