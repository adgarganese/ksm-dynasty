import { describe, expect, it } from "vitest";
import {
  LEAGUE_DEFAULTS,
  aavResignSalaryCents,
  applyDraftPickMoves,
  applyTradeMoves,
  calculateDeadCapOnRelease,
  capSpaceCents,
  capUsedCents,
  createContractOnce,
  createFreeAgentContract,
  createRookieContract,
  dollarsToCents,
  freeAgentBidHelper,
  freeAgentSalaryCents,
  isOverCap,
  processAugust15ForTeam,
  projectTradeCaps,
  shouldProcessTransaction,
  teamCapSnapshot,
  tradeTeamOutcome,
  type ContractInput,
  type DeadCapEntry,
  type RookieScaleSlot,
} from "./index";

const scale: RookieScaleSlot[] = [
  ...Array.from({ length: 12 }, (_, i) => ({
    round: 1,
    pickInRound: i + 1,
    salaryCents: dollarsToCents(40 - i), // 1.01=$40 … 1.12=$29
  })),
  ...Array.from({ length: 12 }, (_, i) => ({
    round: 2,
    pickInRound: i + 1,
    salaryCents: dollarsToCents(20 - i),
  })),
  { round: 3, pickInRound: null, salaryCents: dollarsToCents(8) },
  { round: 4, pickInRound: null, salaryCents: dollarsToCents(4) },
  { round: 5, pickInRound: null, salaryCents: dollarsToCents(2) },
];

function activeContract(
  partial: Omit<ContractInput, "status"> & { status?: ContractInput["status"] },
): ContractInput {
  return { status: "active", ...partial };
}

describe("Section 12 — free agent / contract years", () => {
  it("1. In-season FA pickup with $0 bid → $1 salary, 3 seasons starting this season", () => {
    const c = createFreeAgentContract({
      id: "c1",
      teamId: "t1",
      playerId: "p1",
      bidCents: 0,
      phase: "IN_SEASON",
      currentSeason: 2026,
      upcomingSeason: 2027,
    });
    expect(c.salaryCents).toBe(100);
    expect(c.firstSeason).toBe(2026);
    expect(c.lastSeason).toBe(2028);
    expect(c.acquisitionType).toBe("free_agent");
  });

  it("2. Week 10 pickup in 2026 → contract covers 2026–2028", () => {
    const c = createFreeAgentContract({
      id: "c2",
      teamId: "t1",
      playerId: "p2",
      bidCents: dollarsToCents(12),
      phase: "IN_SEASON",
      currentSeason: 2026,
      upcomingSeason: 2027,
    });
    expect(c.firstSeason).toBe(2026);
    expect(c.lastSeason).toBe(2028);
    expect(c.salaryCents).toBe(dollarsToCents(12));
  });

  it("3. Offseason pickup in 2027's offseason → contract covers 2027–2029", () => {
    const c = createFreeAgentContract({
      id: "c3",
      teamId: "t1",
      playerId: "p3",
      bidCents: dollarsToCents(5),
      phase: "OFFSEASON",
      currentSeason: 2026,
      upcomingSeason: 2027,
    });
    expect(c.firstSeason).toBe(2027);
    expect(c.lastSeason).toBe(2029);
  });

  it("missing bid also becomes $1", () => {
    expect(freeAgentSalaryCents(null)).toBe(100);
    expect(freeAgentSalaryCents(undefined)).toBe(100);
  });
});

describe("Section 12 — rookie scale", () => {
  it("4. Rookie pick 1.05 → salary from scale, 3 seasons starting upcoming season", () => {
    const c = createRookieContract({
      id: "r1",
      teamId: "t1",
      playerId: "rp1",
      round: 1,
      pickInRound: 5,
      scale,
      upcomingSeason: 2027,
    });
    expect(c.salaryCents).toBe(dollarsToCents(36)); // 40 - 4
    expect(c.firstSeason).toBe(2027);
    expect(c.lastSeason).toBe(2029);
    expect(c.acquisitionType).toBe("rookie_draft");
  });

  it("5. Round 4 pick → flat round 4 salary", () => {
    const c = createRookieContract({
      id: "r4",
      teamId: "t1",
      playerId: "rp4",
      round: 4,
      pickInRound: 7,
      scale,
      upcomingSeason: 2027,
    });
    expect(c.salaryCents).toBe(dollarsToCents(4));
  });
});

describe("Section 12 — dead cap", () => {
  it("6. In-season cut of free_agent at $14 → $7.00 dead cap current season only", () => {
    const result = calculateDeadCapOnRelease({
      phase: "IN_SEASON",
      acquisitionType: "free_agent",
      salaryCents: dollarsToCents(14),
    });
    expect(result.applies).toBe(true);
    expect(result.amountCents).toBe(dollarsToCents(7));
  });

  it("7. In-season cut of free_agent at $9 → no dead cap", () => {
    const result = calculateDeadCapOnRelease({
      phase: "IN_SEASON",
      acquisitionType: "free_agent",
      salaryCents: dollarsToCents(9),
    });
    expect(result.applies).toBe(false);
    expect(result.amountCents).toBe(0);
  });

  it("8. In-season cut of rookie_draft at $20 → no dead cap", () => {
    const result = calculateDeadCapOnRelease({
      phase: "IN_SEASON",
      acquisitionType: "rookie_draft",
      salaryCents: dollarsToCents(20),
    });
    expect(result.applies).toBe(false);
  });

  it("9. Offseason cut of free_agent at $30 → no dead cap", () => {
    const result = calculateDeadCapOnRelease({
      phase: "OFFSEASON",
      acquisitionType: "free_agent",
      salaryCents: dollarsToCents(30),
    });
    expect(result.applies).toBe(false);
  });
});

describe("Section 12 — trades", () => {
  it("10. Trade: contract moves unchanged, including acquisition type", () => {
    const original = activeContract({
      id: "trade-c",
      teamId: "team-a",
      playerId: "p-trade",
      salaryCents: dollarsToCents(22),
      firstSeason: 2026,
      lastSeason: 2028,
      acquisitionType: "free_agent",
    });
    const [moved] = applyTradeMoves([original], [
      { contractId: "trade-c", fromTeamId: "team-a", toTeamId: "team-b" },
    ]);
    expect(moved.teamId).toBe("team-b");
    expect(moved.salaryCents).toBe(original.salaryCents);
    expect(moved.firstSeason).toBe(original.firstSeason);
    expect(moved.lastSeason).toBe(original.lastSeason);
    expect(moved.acquisitionType).toBe("free_agent");
  });

  it("11. Three-team trade cap math for all three teams, current and next two seasons", () => {
    const contracts: ContractInput[] = [
      activeContract({
        id: "a1",
        teamId: "A",
        playerId: "pa",
        salaryCents: dollarsToCents(50),
        firstSeason: 2026,
        lastSeason: 2028,
        acquisitionType: "initial_import",
      }),
      activeContract({
        id: "b1",
        teamId: "B",
        playerId: "pb",
        salaryCents: dollarsToCents(30),
        firstSeason: 2026,
        lastSeason: 2028,
        acquisitionType: "free_agent",
      }),
      activeContract({
        id: "c1",
        teamId: "C",
        playerId: "pc",
        salaryCents: dollarsToCents(20),
        firstSeason: 2026,
        lastSeason: 2027,
        acquisitionType: "rookie_draft",
      }),
    ];

    // A sends a1→B, B sends b1→C, C sends c1→A
    const projections = projectTradeCaps({
      teamIds: ["A", "B", "C"],
      contracts,
      deadCap: [],
      moves: [
        { contractId: "a1", fromTeamId: "A", toTeamId: "B" },
        { contractId: "b1", fromTeamId: "B", toTeamId: "C" },
        { contractId: "c1", fromTeamId: "C", toTeamId: "A" },
      ],
      currentSeason: 2026,
    });

    const byTeam = Object.fromEntries(projections.map((p) => [p.teamId, p]));

    // 2026 after: A has $20, B has $50, C has $30
    expect(byTeam.A.after[0].salaryCents).toBe(dollarsToCents(20));
    expect(byTeam.B.after[0].salaryCents).toBe(dollarsToCents(50));
    expect(byTeam.C.after[0].salaryCents).toBe(dollarsToCents(30));

    // 2028: C's former player expired; A has 0, B still has $50, C has $30
    expect(byTeam.A.after[2].salaryCents).toBe(0);
    expect(byTeam.B.after[2].salaryCents).toBe(dollarsToCents(50));
    expect(byTeam.C.after[2].salaryCents).toBe(dollarsToCents(30));

    // before snapshots preserved
    expect(byTeam.A.before[0].salaryCents).toBe(dollarsToCents(50));
  });

  it("Draft pick ownership moves without touching contracts", () => {
    const picks = [
      {
        id: "pick-1",
        season: 2027,
        round: 1,
        originalTeamId: "A",
        currentTeamId: "A",
        pickInRound: 3,
      },
    ];
    const [moved] = applyDraftPickMoves(picks, [
      { draftPickId: "pick-1", fromTeamId: "A", toTeamId: "B" },
    ]);
    expect(moved.currentTeamId).toBe("B");
    expect(moved.originalTeamId).toBe("A");
  });

  it("tradeTeamOutcome flags over-cap and over-roster after", () => {
    const before = {
      teamId: "t",
      season: 2026,
      salaryCents: 20_000,
      deadCapCents: 0,
      capUsedCents: 20_000,
      capSpaceCents: 15_000,
      overCap: false,
      activeCount: 27,
      irCount: 0,
      overRoster: false,
      overIr: false,
    };
    const after = {
      ...before,
      salaryCents: 36_000,
      capUsedCents: 36_000,
      capSpaceCents: -1_000,
      overCap: true,
      activeCount: 29,
      overRoster: true,
    };
    const outcome = tradeTeamOutcome(before, after);
    expect(outcome.okBefore).toBe(true);
    expect(outcome.okAfter).toBe(false);
    expect(outcome.overCapAfter).toBe(true);
    expect(outcome.overRosterAfter).toBe(true);
  });
});

describe("Section 12 — cap math", () => {
  it("12. IR players count against the cap", () => {
    const contracts: ContractInput[] = [
      activeContract({
        id: "ir1",
        teamId: "t1",
        playerId: "pir",
        salaryCents: dollarsToCents(25),
        firstSeason: 2026,
        lastSeason: 2028,
        acquisitionType: "free_agent",
        onIr: true,
      }),
      activeContract({
        id: "act1",
        teamId: "t1",
        playerId: "pact",
        salaryCents: dollarsToCents(10),
        firstSeason: 2026,
        lastSeason: 2028,
        acquisitionType: "initial_import",
        onIr: false,
      }),
    ];
    const snap = teamCapSnapshot({
      teamId: "t1",
      season: 2026,
      contracts,
      deadCap: [],
    });
    expect(snap.salaryCents).toBe(dollarsToCents(35));
    expect(snap.irCount).toBe(1);
    expect(snap.activeCount).toBe(1);
  });

  it("13. Cap used includes dead cap; team at $351 is flagged over the cap", () => {
    const contracts: ContractInput[] = [
      activeContract({
        id: "big",
        teamId: "t1",
        playerId: "pbig",
        salaryCents: dollarsToCents(340),
        firstSeason: 2026,
        lastSeason: 2028,
        acquisitionType: "initial_import",
      }),
    ];
    const dead: DeadCapEntry[] = [
      {
        teamId: "t1",
        season: 2026,
        amountCents: dollarsToCents(11),
      },
    ];
    const used = capUsedCents({
      contracts,
      deadCap: dead,
      teamId: "t1",
      season: 2026,
    });
    expect(used).toBe(dollarsToCents(351));
    expect(isOverCap(used)).toBe(true);
    expect(capSpaceCents(used)).toBe(dollarsToCents(-1));
  });
});

describe("Section 12 — expiring / August 15", () => {
  it("14. Expiring contract with AAV $0 or missing → $1", () => {
    expect(aavResignSalaryCents(0)).toBe(100);
    expect(aavResignSalaryCents(null)).toBe(100);
    expect(aavResignSalaryCents(undefined)).toBe(100);
    expect(aavResignSalaryCents(dollarsToCents(18))).toBe(dollarsToCents(18));
  });

  it("15. August 15: room for 2 of 3 pending → re-sign in priority order, release third", () => {
    const results = processAugust15ForTeam({
      availableCapCents: dollarsToCents(25),
      pending: [
        {
          contractId: "first",
          playerId: "p1",
          teamId: "t1",
          aavCents: dollarsToCents(12),
          choice: "pending",
          priority: 1,
        },
        {
          contractId: "second",
          playerId: "p2",
          teamId: "t1",
          aavCents: dollarsToCents(12),
          choice: "pending",
          priority: 2,
        },
        {
          contractId: "third",
          playerId: "p3",
          teamId: "t1",
          aavCents: dollarsToCents(12),
          choice: "pending",
          priority: 3,
        },
      ],
    });
    expect(results.map((r) => r.contractId)).toEqual([
      "first",
      "second",
      "third",
    ]);
    expect(results[0]).toMatchObject({ contractId: "first", action: "resign" });
    expect(results[1]).toMatchObject({
      contractId: "second",
      action: "resign",
    });
    expect(results[2]).toMatchObject({
      contractId: "third",
      action: "release",
    });
  });

  it("16. August 15 with no priority → highest AAV first", () => {
    const results = processAugust15ForTeam({
      availableCapCents: dollarsToCents(25),
      pending: [
        {
          contractId: "cheap",
          playerId: "p1",
          teamId: "t1",
          aavCents: dollarsToCents(5),
          choice: "pending",
          priority: null,
        },
        {
          contractId: "mid",
          playerId: "p2",
          teamId: "t1",
          aavCents: dollarsToCents(10),
          choice: "pending",
          priority: null,
        },
        {
          contractId: "star",
          playerId: "p3",
          teamId: "t1",
          aavCents: dollarsToCents(20),
          choice: "pending",
          priority: null,
        },
      ],
    });
    expect(results.map((r) => r.contractId)).toEqual([
      "star",
      "mid",
      "cheap",
    ]);
    expect(results[0].action).toBe("resign"); // $20
    expect(results[1].action).toBe("release"); // $10 won't fit in remaining $5
    expect(results[2].action).toBe("resign"); // $5 fits
  });
});

describe("Section 12 — sync gates", () => {
  it("17. Same Sleeper transaction processed twice → only one contract created", () => {
    const processed = new Set<string>();
    const make = () =>
      createContractOnce({
        sleeperTransactionId: "txn-100",
        occurredAt: "2026-10-01T12:00:00Z",
        processedIds: processed,
        baselineTimestamp: null,
        create: () =>
          createFreeAgentContract({
            id: "once",
            teamId: "t1",
            playerId: "p1",
            bidCents: dollarsToCents(3),
            phase: "IN_SEASON",
            currentSeason: 2026,
            upcomingSeason: 2027,
            sourceTransactionId: "txn-100",
          }),
      });

    const first = make();
    const second = make();
    expect(first.created).not.toBeNull();
    expect(second.created).toBeNull();
    expect(second.gate.reason).toBe("already_processed");
  });

  it("18. Transactions before the baseline timestamp are ignored", () => {
    const gate = shouldProcessTransaction({
      sleeperTransactionId: "txn-old",
      occurredAt: "2025-01-01T00:00:00Z",
      processedIds: new Set(),
      baselineTimestamp: "2026-06-01T00:00:00Z",
    });
    expect(gate.shouldProcess).toBe(false);
    expect(gate.reason).toBe("before_baseline");

    const after = shouldProcessTransaction({
      sleeperTransactionId: "txn-new",
      occurredAt: "2026-09-01T00:00:00Z",
      processedIds: new Set(),
      baselineTimestamp: "2026-06-01T00:00:00Z",
    });
    expect(after.shouldProcess).toBe(true);
  });
});

describe("Section 12 — bid helper (FAAB = empty cap space)", () => {
  it("19. Never suggests less than $1 and never more than cap space", () => {
    const withRoom = freeAgentBidHelper({
      capSpaceCents: dollarsToCents(42),
      openRosterSpots: 1,
    });
    expect(withRoom.canBid).toBe(true);
    expect(withRoom.maxBidCents).toBe(dollarsToCents(42));
    expect(withRoom.maxBidCents).toBeGreaterThanOrEqual(
      LEAGUE_DEFAULTS.minimumSalaryCents,
    );
    expect(withRoom.maxBidCents).toBeLessThanOrEqual(dollarsToCents(42));
    expect(withRoom.deadCapWarningAtMax).toBe(true); // ≥ $10

    const tight = freeAgentBidHelper({
      capSpaceCents: dollarsToCents(5),
      openRosterSpots: 2,
    });
    expect(tight.maxBidCents).toBe(dollarsToCents(5));
    expect(tight.deadCapWarningAtMax).toBe(false);

    const noRoom = freeAgentBidHelper({
      capSpaceCents: dollarsToCents(0),
      openRosterSpots: 3,
    });
    expect(noRoom.canBid).toBe(false);
    expect(noRoom.maxBidCents).toBe(0);

    const noSpot = freeAgentBidHelper({
      capSpaceCents: dollarsToCents(50),
      openRosterSpots: 0,
    });
    expect(noSpot.canBid).toBe(false);
  });
});
