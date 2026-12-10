/**
 * Notification kinds used across sync, trades, expiring, and violations.
 * Email preference category: which profile toggle gates non-essential mail.
 * `required` kinds always email (violations).
 */
export const NOTIFICATION_KINDS = {
  violation_opened: {
    emailCategory: "required" as const,
  },
  violation_resolved: {
    emailCategory: "required" as const,
  },
  trade_review_submitted: {
    emailCategory: "trades" as const,
  },
  trade_review_approved: {
    emailCategory: "trades" as const,
  },
  trade_review_flagged: {
    emailCategory: "trades" as const,
  },
  expiring_contracts_available: {
    emailCategory: "expiring" as const,
  },
  expiring_aav_ready: {
    emailCategory: "expiring" as const,
  },
  expiring_reminder_7d: {
    emailCategory: "expiring" as const,
  },
  expiring_reminder_1d: {
    emailCategory: "expiring" as const,
  },
  august_15_results: {
    emailCategory: "expiring" as const,
  },
  discrepancy_batch: {
    emailCategory: "discrepancies" as const,
  },
} as const;

export type NotificationKind = keyof typeof NOTIFICATION_KINDS;

export type EmailCategory =
  (typeof NOTIFICATION_KINDS)[NotificationKind]["emailCategory"];

export type EmailPreferenceFlags = {
  email_trades: boolean;
  email_expiring: boolean;
  email_discrepancies: boolean;
};

export function isNotificationKind(value: string): value is NotificationKind {
  return value in NOTIFICATION_KINDS;
}

/** Whether this kind should send email given the user's preference toggles. */
export function shouldSendEmailForKind(
  kind: NotificationKind,
  prefs: EmailPreferenceFlags,
): boolean {
  const category = NOTIFICATION_KINDS[kind].emailCategory;
  if (category === "required") return true;
  if (category === "trades") return prefs.email_trades;
  if (category === "expiring") return prefs.email_expiring;
  if (category === "discrepancies") return prefs.email_discrepancies;
  return false;
}

export function violationTypeLabel(
  type: "over_cap" | "over_roster" | "over_ir" | string,
): string {
  switch (type) {
    case "over_cap":
      return "over the salary cap";
    case "over_roster":
      return "over the active roster limit";
    case "over_ir":
      return "over the IR limit";
    default:
      return type.replaceAll("_", " ");
  }
}
