"use server";

import { revalidatePath } from "next/cache";

import { isCommissionerRole } from "@/lib/auth/permissions";
import { ensureProfileForUser } from "@/lib/auth/profile";
import { createClient } from "@/lib/supabase/server";
import { runLeagueSync, runPlayerDatabaseSync } from "@/lib/sync/run";
import type { SyncResult } from "@/lib/sync/types";

export type SyncActionState = {
  error?: string;
  result?: SyncResult;
};

async function requireCommissioner() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: "You must be signed in." as const };
  }
  const profile = await ensureProfileForUser(user);
  if (!isCommissionerRole(profile.role)) {
    return { error: "Only the commissioner can run Sync now." as const };
  }
  return { profile };
}

export async function syncNowAction(): Promise<SyncActionState> {
  const auth = await requireCommissioner();
  if ("error" in auth && auth.error) return { error: auth.error };

  const result = await runLeagueSync({
    triggerSource: "manual",
    actorLabel: auth.profile!.email,
    refreshPlayersIfStale: true,
  });

  revalidatePath("/");
  revalidatePath("/commissioner/sync");
  revalidatePath("/more");

  if (result.status === "failed") {
    return {
      error: result.errorMessage ?? "Sync failed.",
      result,
    };
  }

  return { result };
}

export async function refreshPlayersNowAction(): Promise<SyncActionState> {
  const auth = await requireCommissioner();
  if ("error" in auth && auth.error) return { error: auth.error };

  const result = await runPlayerDatabaseSync({
    triggerSource: "manual",
    actorLabel: auth.profile!.email,
  });

  revalidatePath("/commissioner/sync");
  revalidatePath("/players");

  if (result.status === "failed") {
    return {
      error: result.errorMessage ?? "Player refresh failed.",
      result,
    };
  }

  return { result };
}
