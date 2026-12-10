import { describe, expect, it } from "vitest";

import {
  availableCapForAugust15,
  contractsExpiringAfterSeason,
  createAavResignContract,
  processAugust15ForTeam,
  projectedCapAfterExpiringChoices,
  dollarsToCents,
  type ContractInput,
} from "@/lib/rules";

function activeContract(
  partial: Partial<ContractInput> &
    Pick<ContractInput, "id" | "teamId" | "playerId" | "salaryCents">,
): ContractInput {
  return {
    firstSeason: 2026,
    lastSeason: 2028,
    acquisitionType: "initial_import",
    status: "active",
    ...partial,
  };
}

describe("projectedCapAfterExpiringChoices", () => {
  it("adds AAV for re-sign / pending and skips releases", () => {
    const contracts: ContractInput[] = [
      activeContract({
        id: "keep",
        teamId: "t1",
        playerId: "pk",
        salaryCents: dollarsToCents(100),
        firstSeason: 2027,
        lastSeason: 2029,
      }),
    ];
    const projection = projectedCapAfterExpiringChoices({
      teamId: "t1",
      upcomingSeason: 2027,
      contracts,
      deadCap: [],
      pending: [
        {
          contractId: "e1",
          playerId: "p1",
          teamId: "t1",
          aavCents: dollarsToCents(20),
          choice: "resign",
          priority: 1,
        },
        {
          contractId: "e2",
          playerId: "p2",
          teamId: "t1",
          aavCents: dollarsToCents(30),
          choice: "release",
          priority: 2,
        },
        {
          contractId: "e3",
          playerId: "p3",
          teamId: "t1",
          aavCents: null,
          choice: "pending",
          priority: 3,
        },
      ],
    });
    // 100 + 20 resign + $1 pending AAV = 121
    expect(projection.baseSalaryCents).toBe(dollarsToCents(100));
    expect(projection.resignSalaryCents).toBe(dollarsToCents(21));
    expect(projection.projectedUsedCents).toBe(dollarsToCents(121));
    expect(projection.releaseCount).toBe(1);
    expect(projection.aavPendingCount).toBe(1);
  });
});

describe("availableCapForAugust15", () => {
  it("ignores pending_expiring salaries for upcoming season room", () => {
    const contracts: ContractInput[] = [
      activeContract({
        id: "keep",
        teamId: "t1",
        playerId: "pk",
        salaryCents: dollarsToCents(300),
        firstSeason: 2027,
        lastSeason: 2029,
      }),
      {
        id: "exp",
        teamId: "t1",
        playerId: "pe",
        salaryCents: dollarsToCents(50),
        firstSeason: 2024,
        lastSeason: 2026,
        acquisitionType: "initial_import",
        status: "pending_expiring",
      },
    ];
    const room = availableCapForAugust15({
      teamId: "t1",
      upcomingSeason: 2027,
      contracts,
      deadCap: [],
    });
    expect(room).toBe(dollarsToCents(50));
  });
});

describe("contractsExpiringAfterSeason", () => {
  it("selects active contracts whose last season just ended", () => {
    const ids = contractsExpiringAfterSeason(
      [
        {
          id: "a",
          lastSeason: 2026,
          status: "active",
        },
        {
          id: "b",
          lastSeason: 2027,
          status: "active",
        },
        {
          id: "c",
          lastSeason: 2026,
          status: "released",
        },
      ],
      2026,
    );
    expect(ids).toEqual(["a"]);
  });
});

describe("createAavResignContract", () => {
  it("builds a 3-year aav_resign from the upcoming season", () => {
    const c = createAavResignContract({
      id: "new",
      teamId: "t1",
      playerId: "p1",
      aavCents: dollarsToCents(18),
      upcomingSeason: 2027,
    });
    expect(c.acquisitionType).toBe("aav_resign");
    expect(c.firstSeason).toBe(2027);
    expect(c.lastSeason).toBe(2029);
    expect(c.salaryCents).toBe(dollarsToCents(18));
  });
});

describe("August 15 priority vs projected choices", () => {
  it("releases overflow after priority order even if owner chose resign", () => {
    const results = processAugust15ForTeam({
      availableCapCents: dollarsToCents(20),
      pending: [
        {
          contractId: "a",
          playerId: "p1",
          teamId: "t1",
          aavCents: dollarsToCents(12),
          choice: "resign",
          priority: 1,
        },
        {
          contractId: "b",
          playerId: "p2",
          teamId: "t1",
          aavCents: dollarsToCents(12),
          choice: "resign",
          priority: 2,
        },
      ],
    });
    expect(results[0]?.action).toBe("resign");
    expect(results[1]?.action).toBe("release");
  });
});
