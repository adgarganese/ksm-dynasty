import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type LastSyncInfo = {
  finishedAt: string | null;
  status: string | null;
  triggerSource: string | null;
  relativeLabel: string;
};

export function formatSyncedAgo(
  finishedAt: string | null,
  now: Date = new Date(),
): string {
  if (!finishedAt) return "Never synced";
  const ms = now.getTime() - new Date(finishedAt).getTime();
  if (!Number.isFinite(ms) || ms < 0) return "Just synced";
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return "Synced just now";
  if (minutes === 1) return "Synced 1 minute ago";
  if (minutes < 60) return `Synced ${minutes} minutes ago`;
  const hours = Math.floor(minutes / 60);
  if (hours === 1) return "Synced 1 hour ago";
  if (hours < 48) return `Synced ${hours} hours ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "Synced 1 day ago" : `Synced ${days} days ago`;
}

export async function getLastSuccessfulSync(): Promise<LastSyncInfo> {
  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from("sync_runs")
      .select("finished_at, status, trigger_source")
      .eq("status", "success")
      .order("finished_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    return {
      finishedAt: data?.finished_at ?? null,
      status: data?.status ?? null,
      triggerSource: data?.trigger_source ?? null,
      relativeLabel: formatSyncedAgo(data?.finished_at ?? null),
    };
  } catch {
    return {
      finishedAt: null,
      status: null,
      triggerSource: null,
      relativeLabel: "Sync status unavailable",
    };
  }
}

export async function getRecentSyncRuns(limit = 20) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("sync_runs")
    .select("*")
    .order("started_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return data ?? [];
}
