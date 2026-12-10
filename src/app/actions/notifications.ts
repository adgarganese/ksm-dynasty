"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireApprovedMember } from "@/lib/auth/require-member";
import { getCurrentProfile } from "@/lib/auth/profile";
import { createClient } from "@/lib/supabase/server";
import type { Notification } from "@/lib/supabase/types";

export type NotificationActionState = {
  error?: string;
  success?: string;
};

export async function listMyNotifications(limit = 30): Promise<{
  notifications: Notification[];
  unreadCount: number;
  error?: string;
}> {
  const profile = await getCurrentProfile();
  if (!profile) {
    return { notifications: [], unreadCount: 0, error: "Not signed in." };
  }

  const supabase = await createClient();
  const [{ data, error }, { count }] = await Promise.all([
    supabase
      .from("notifications")
      .select("*")
      .eq("user_id", profile.id)
      .order("created_at", { ascending: false })
      .limit(limit),
    supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", profile.id)
      .is("read_at", null),
  ]);

  if (error) {
    return { notifications: [], unreadCount: 0, error: error.message };
  }

  return {
    notifications: data ?? [],
    unreadCount: count ?? 0,
  };
}

export async function markNotificationReadAction(
  notificationId: string,
): Promise<NotificationActionState> {
  const auth = await requireApprovedMember();
  if ("error" in auth) return { error: auth.error };

  const id = z.string().uuid().safeParse(notificationId);
  if (!id.success) return { error: "Invalid notification." };

  const { error } = await auth.supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", id.data)
    .eq("user_id", auth.profile.id)
    .is("read_at", null);

  if (error) return { error: error.message };
  revalidatePath("/");
  return { success: "Marked read." };
}

export async function markAllNotificationsReadAction(): Promise<NotificationActionState> {
  const auth = await requireApprovedMember();
  if ("error" in auth) return { error: auth.error };

  const { error } = await auth.supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", auth.profile.id)
    .is("read_at", null);

  if (error) return { error: error.message };
  revalidatePath("/");
  return { success: "All notifications marked read." };
}

const prefsSchema = z.object({
  email_trades: z.boolean(),
  email_expiring: z.boolean(),
  email_discrepancies: z.boolean(),
});

export async function updateEmailPreferencesAction(
  _prev: NotificationActionState,
  formData: FormData,
): Promise<NotificationActionState> {
  const auth = await requireApprovedMember();
  if ("error" in auth) return { error: auth.error };

  const parsed = prefsSchema.safeParse({
    email_trades: formData.get("email_trades") === "on",
    email_expiring: formData.get("email_expiring") === "on",
    email_discrepancies: formData.get("email_discrepancies") === "on",
  });
  if (!parsed.success) {
    return { error: "Invalid email preferences." };
  }

  const { error } = await auth.supabase
    .from("profiles")
    .update({
      email_trades: parsed.data.email_trades,
      email_expiring: parsed.data.email_expiring,
      email_discrepancies: parsed.data.email_discrepancies,
    })
    .eq("id", auth.profile.id);

  if (error) return { error: error.message };

  revalidatePath("/more");
  revalidatePath("/profile");
  return { success: "Email preferences saved." };
}
