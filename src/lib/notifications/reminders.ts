import { nextExpiringDeadline } from "@/lib/league/deadline";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/lib/supabase/types";

import { deliverNotifications, listOwnerIdsForTeams } from "./deliver";
import type { NotificationKind } from "./kinds";

/**
 * During OFFSEASON sync, send 7-day and 1-day August 15 reminders once each
 * per owner with pending expiring decisions for the upcoming deadline year.
 */
export async function maybeSendExpiringReminders(args: {
  phase: "IN_SEASON" | "OFFSEASON";
  deadlineMonth: number;
  deadlineDay: number;
  timeZone: string;
  now?: Date;
}): Promise<{ sent7d: number; sent1d: number }> {
  if (args.phase !== "OFFSEASON") {
    return { sent7d: 0, sent1d: 0 };
  }

  const now = args.now ?? new Date();
  const { daysRemaining, deadline } = nextExpiringDeadline({
    now,
    month: args.deadlineMonth,
    day: args.deadlineDay,
    timeZone: args.timeZone,
  });

  let kind: NotificationKind | null = null;
  if (daysRemaining === 7) kind = "expiring_reminder_7d";
  else if (daysRemaining === 1) kind = "expiring_reminder_1d";
  if (!kind) return { sent7d: 0, sent1d: 0 };

  const deadlineYear = Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone: args.timeZone,
      year: "numeric",
    }).format(deadline),
  );

  const admin = createAdminClient();
  const { data: pending, error } = await admin
    .from("contracts")
    .select("id, team_id")
    .eq("status", "pending_expiring");
  if (error) throw new Error(error.message);
  if (!pending?.length) return { sent7d: 0, sent1d: 0 };

  const teamIds = [...new Set(pending.map((c) => c.team_id))];
  const owners = await listOwnerIdsForTeams(teamIds);
  if (!owners.length) return { sent7d: 0, sent1d: 0 };

  const ownerIds = owners.map((o) => o.id);
  const { data: existing } = await admin
    .from("notifications")
    .select("user_id, payload")
    .eq("kind", kind)
    .in("user_id", ownerIds);

  const already = new Set<string>();
  for (const row of existing ?? []) {
    const payload = row.payload as { deadline_year?: number } | null;
    if (payload?.deadline_year === deadlineYear) {
      already.add(row.user_id);
    }
  }

  const dayLabel = kind === "expiring_reminder_7d" ? "7 days" : "1 day";
  const drafts = owners
    .filter((o) => !already.has(o.id))
    .map((o) => ({
      userId: o.id,
      kind,
      title: `Expiring contracts: ${dayLabel} left`,
      body: `August 15 is in ${dayLabel}. Re-sign or release pending players before auto-processing.`,
      href: "/expiring",
      payload: {
        deadline_year: deadlineYear,
        days_remaining: daysRemaining,
      } as Json,
    }));

  if (!drafts.length) return { sent7d: 0, sent1d: 0 };

  const result = await deliverNotifications(drafts);
  if (kind === "expiring_reminder_7d") {
    return { sent7d: result.created, sent1d: 0 };
  }
  return { sent7d: 0, sent1d: result.created };
}
