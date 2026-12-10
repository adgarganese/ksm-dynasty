import { describe, expect, it } from "vitest";

import {
  NEAR_CAP_THRESHOLD_CENTS,
  capStatusKind,
  capStatusLabel,
} from "./cap-status";
import { nextExpiringDeadline } from "./deadline";
import { draftPickSalaryDisplay } from "./rookie-pick";

describe("capStatusKind", () => {
  it("marks over cap", () => {
    expect(capStatusKind({ overCap: true, capSpaceCents: -100 })).toBe("over");
    expect(capStatusLabel("over")).toBe("Over cap");
  });

  it("marks near cap under $15 space", () => {
    expect(
      capStatusKind({
        overCap: false,
        capSpaceCents: NEAR_CAP_THRESHOLD_CENTS - 1,
      }),
    ).toBe("near");
    expect(
      capStatusKind({
        overCap: false,
        capSpaceCents: NEAR_CAP_THRESHOLD_CENTS,
      }),
    ).toBe("compliant");
  });
});

describe("nextExpiringDeadline", () => {
  it("counts days to the next August 15", () => {
    const now = new Date("2026-08-01T16:00:00.000Z");
    const result = nextExpiringDeadline({
      now,
      month: 8,
      day: 15,
      timeZone: "America/New_York",
    });
    expect(result.daysRemaining).toBeGreaterThan(0);
    expect(result.daysRemaining).toBeLessThanOrEqual(15);
    expect(result.isPastThisYear).toBe(false);
  });
});

describe("draftPickSalaryDisplay", () => {
  const scale = [
    { round: 1, pickInRound: 1, salaryCents: 5000 },
    { round: 1, pickInRound: 2, salaryCents: 4500 },
    { round: 3, pickInRound: null, salaryCents: 1000 },
  ];

  it("returns exact salary for known slot", () => {
    const d = draftPickSalaryDisplay({
      round: 1,
      pickInRound: 1,
      scale,
    });
    expect(d.kind).toBe("exact");
    expect(d.cents).toBe(5000);
  });

  it("returns range when pick_in_round unknown", () => {
    const d = draftPickSalaryDisplay({
      round: 1,
      pickInRound: null,
      scale,
    });
    expect(d.kind).toBe("range");
    expect(d.minCents).toBe(4500);
    expect(d.maxCents).toBe(5000);
  });

  it("returns flat round salary", () => {
    const d = draftPickSalaryDisplay({
      round: 3,
      pickInRound: null,
      scale,
    });
    expect(d.kind).toBe("exact");
    expect(d.cents).toBe(1000);
  });
});
