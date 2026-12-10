import { describe, expect, it } from "vitest";

import { getEmailTransportMode } from "@/lib/email/send";
import {
  shouldSendEmailForKind,
  violationTypeLabel,
} from "@/lib/notifications/kinds";
import { nextExpiringDeadline } from "@/lib/league/deadline";

describe("notification email preferences", () => {
  const allOn = {
    email_trades: true,
    email_expiring: true,
    email_discrepancies: true,
  };

  it("always sends violation emails even when prefs are off", () => {
    const off = {
      email_trades: false,
      email_expiring: false,
      email_discrepancies: false,
    };
    expect(shouldSendEmailForKind("violation_opened", off)).toBe(true);
    expect(shouldSendEmailForKind("violation_resolved", off)).toBe(true);
  });

  it("respects trade / expiring / discrepancy toggles", () => {
    expect(shouldSendEmailForKind("trade_review_submitted", allOn)).toBe(true);
    expect(
      shouldSendEmailForKind("trade_review_approved", {
        ...allOn,
        email_trades: false,
      }),
    ).toBe(false);

    expect(shouldSendEmailForKind("expiring_reminder_7d", allOn)).toBe(true);
    expect(
      shouldSendEmailForKind("august_15_results", {
        ...allOn,
        email_expiring: false,
      }),
    ).toBe(false);

    expect(shouldSendEmailForKind("discrepancy_batch", allOn)).toBe(true);
    expect(
      shouldSendEmailForKind("discrepancy_batch", {
        ...allOn,
        email_discrepancies: false,
      }),
    ).toBe(false);
  });

  it("labels violation types for humans", () => {
    expect(violationTypeLabel("over_cap")).toContain("salary cap");
    expect(violationTypeLabel("over_roster")).toContain("roster");
    expect(violationTypeLabel("over_ir")).toContain("IR");
  });
});

describe("email transport mode", () => {
  it("defaults to dry_run without Gmail credentials", () => {
    const prevUser = process.env.GMAIL_USER;
    const prevPass = process.env.GMAIL_APP_PASSWORD;
    const prevDry = process.env.EMAIL_DRY_RUN;
    delete process.env.GMAIL_USER;
    delete process.env.GMAIL_APP_PASSWORD;
    delete process.env.EMAIL_DRY_RUN;

    expect(getEmailTransportMode()).toBe("dry_run");

    process.env.GMAIL_USER = prevUser;
    process.env.GMAIL_APP_PASSWORD = prevPass;
    process.env.EMAIL_DRY_RUN = prevDry;
  });

  it("uses dry_run when EMAIL_DRY_RUN is true even with credentials", () => {
    const prevUser = process.env.GMAIL_USER;
    const prevPass = process.env.GMAIL_APP_PASSWORD;
    const prevDry = process.env.EMAIL_DRY_RUN;
    process.env.GMAIL_USER = "league@gmail.com";
    process.env.GMAIL_APP_PASSWORD = "abcd efgh ijkl mnop";
    process.env.EMAIL_DRY_RUN = "true";

    expect(getEmailTransportMode()).toBe("dry_run");

    process.env.GMAIL_USER = prevUser;
    process.env.GMAIL_APP_PASSWORD = prevPass;
    process.env.EMAIL_DRY_RUN = prevDry;
  });

  it("uses gmail when credentials exist and dry-run is off", () => {
    const prevUser = process.env.GMAIL_USER;
    const prevPass = process.env.GMAIL_APP_PASSWORD;
    const prevDry = process.env.EMAIL_DRY_RUN;
    process.env.GMAIL_USER = "league@gmail.com";
    process.env.GMAIL_APP_PASSWORD = "abcd efgh ijkl mnop";
    delete process.env.EMAIL_DRY_RUN;

    expect(getEmailTransportMode()).toBe("gmail");

    process.env.GMAIL_USER = prevUser;
    process.env.GMAIL_APP_PASSWORD = prevPass;
    process.env.EMAIL_DRY_RUN = prevDry;
  });
});

describe("expiring reminder day matching", () => {
  it("maps 7 and 1 days remaining for reminder kinds", () => {
    // Fixed "now" ~7 days before Aug 15 2027 in America/New_York.
    const sevenOut = nextExpiringDeadline({
      now: new Date("2027-08-08T16:00:00.000Z"),
      month: 8,
      day: 15,
      timeZone: "America/New_York",
    });
    expect(sevenOut.daysRemaining).toBe(7);

    const oneOut = nextExpiringDeadline({
      now: new Date("2027-08-14T16:00:00.000Z"),
      month: 8,
      day: 15,
      timeZone: "America/New_York",
    });
    expect(oneOut.daysRemaining).toBe(1);
  });
});
