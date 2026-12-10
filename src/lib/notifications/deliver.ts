import { absoluteSiteLink, sendEmail } from "@/lib/email";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/lib/supabase/types";

import {
  isNotificationKind,
  shouldSendEmailForKind,
  type EmailPreferenceFlags,
  type NotificationKind,
} from "./kinds";

export type NotifyDraft = {
  userId: string;
  kind: NotificationKind;
  title: string;
  body?: string | null;
  href?: string | null;
  payload?: Json;
};

export type DeliverResult = {
  created: number;
  emailed: number;
  dryRun: number;
  failed: number;
};

type ProfileMailRow = {
  id: string;
  email: string;
  email_trades: boolean;
  email_expiring: boolean;
  email_discrepancies: boolean;
};

function prefsFromProfile(row: ProfileMailRow): EmailPreferenceFlags {
  return {
    email_trades: row.email_trades,
    email_expiring: row.email_expiring,
    email_discrepancies: row.email_discrepancies,
  };
}

/**
 * Insert in-app notification rows and send email when allowed.
 * Always uses the service-role client (cron / system / commissioner flows).
 */
export async function deliverNotifications(
  drafts: NotifyDraft[],
): Promise<DeliverResult> {
  const result: DeliverResult = {
    created: 0,
    emailed: 0,
    dryRun: 0,
    failed: 0,
  };
  if (!drafts.length) return result;

  const admin = createAdminClient();
  const userIds = [...new Set(drafts.map((d) => d.userId))];

  const { data: profiles, error } = await admin
    .from("profiles")
    .select(
      "id, email, email_trades, email_expiring, email_discrepancies",
    )
    .in("id", userIds);
  if (error) throw new Error(error.message);

  const byId = new Map((profiles ?? []).map((p) => [p.id, p as ProfileMailRow]));

  for (const draft of drafts) {
    if (!isNotificationKind(draft.kind)) continue;
    const profile = byId.get(draft.userId);
    if (!profile) continue;

    const { data: row, error: insertError } = await admin
      .from("notifications")
      .insert({
        user_id: draft.userId,
        kind: draft.kind,
        title: draft.title,
        body: draft.body ?? null,
        href: draft.href ?? null,
        payload: draft.payload ?? null,
      })
      .select("id")
      .single();

    if (insertError || !row) {
      console.error("[notifications] insert failed", insertError?.message);
      result.failed += 1;
      continue;
    }
    result.created += 1;

    if (!shouldSendEmailForKind(draft.kind, prefsFromProfile(profile))) {
      continue;
    }

    const link = absoluteSiteLink(draft.href);
    const text = [
      draft.title,
      draft.body?.trim() || null,
      `Open: ${link}`,
      "",
      "— Kon Su Ming Dynasty",
    ]
      .filter((line) => line !== null)
      .join("\n");

    const sendResult = await sendEmail({
      to: profile.email,
      subject: `[KSM] ${draft.title}`,
      text,
      html: `<p><strong>${escapeHtml(draft.title)}</strong></p>${
        draft.body
          ? `<p>${escapeHtml(draft.body)}</p>`
          : ""
      }<p><a href="${escapeHtml(link)}">${escapeHtml(link)}</a></p>`,
    });

    if (sendResult.ok) {
      if (sendResult.mode === "dry_run") result.dryRun += 1;
      else result.emailed += 1;

      await admin
        .from("notifications")
        .update({ email_sent_at: new Date().toISOString() })
        .eq("id", row.id);
    } else {
      result.failed += 1;
    }
  }

  return result;
}

export async function listCommissionerIds(): Promise<string[]> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("profiles")
    .select("id")
    .eq("role", "commissioner");
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => r.id);
}

export async function listOwnerIdsForTeams(
  teamIds: string[],
): Promise<Array<{ id: string; team_id: string }>> {
  if (!teamIds.length) return [];
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("profiles")
    .select("id, team_id")
    .in("team_id", teamIds);
  if (error) throw new Error(error.message);
  return (data ?? []).filter(
    (r): r is { id: string; team_id: string } => Boolean(r.team_id),
  );
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
